import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import type { AssetDocumentType, SessionUser } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { AssetDocument } from '../../generated/prisma/client.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { detectFileType, FILE_EXTENSIONS } from '../storage/file-type.js';
import { StorageService } from '../storage/storage.service.js';
import { readFileName, type UploadedDocument } from '../storage/uploaded-file.js';
import { AssetsService } from './assets.service.js';

const describe = ({ type, fileName }: AssetDocument) => ({ type, fileName });

/** Photos and invoices of an asset (NF-07). */
@Injectable()
export class AssetDocumentsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly assets: AssetsService,
  ) {}

  async add(
    actor: Actor,
    assetId: string,
    type: AssetDocumentType,
    file: UploadedDocument | undefined,
  ): Promise<{ id: string }> {
    const mimeType = file && detectFileType(file.buffer);
    if (!mimeType || (type === 'PHOTO' && mimeType === 'application/pdf')) {
      throw new AppException('FILE_NOT_ALLOWED');
    }
    const { companyId, user } = actor;
    const storageKey = `${companyId}/${randomUUID()}.${FILE_EXTENSIONS[mimeType]}`;
    await this.storage.save(storageKey, file.buffer);
    try {
      return await this.db.forCompany(companyId, async (tx) => {
        await this.assets.findVisible(tx, user, assetId);
        const document = await tx.assetDocument.create({
          data: {
            companyId,
            assetId,
            type,
            fileName: readFileName(file),
            storageKey,
            mimeType,
            sizeBytes: file.buffer.length,
            uploadedById: user.id,
          },
        });
        await this.audit.recordChange(tx, actor, {
          action: 'ADD_FILE',
          entity: 'asset',
          entityId: assetId,
          after: describe(document),
        });
        return { id: document.id };
      });
    } catch (error) {
      await this.storage.remove(storageKey);
      throw error;
    }
  }

  async open(
    user: SessionUser,
    assetId: string,
    id: string,
  ): Promise<{ document: AssetDocument; content: Readable }> {
    const document = await this.db.forCompany(user.company.id, (tx) =>
      this.find(tx, user, assetId, id),
    );
    return { document, content: await this.storage.open(document.storageKey) };
  }

  async remove(actor: Actor, assetId: string, id: string): Promise<void> {
    const { storageKey } = await this.db.forCompany(actor.companyId, async (tx) => {
      const document = await this.find(tx, actor.user, assetId, id);
      await tx.assetDocument.delete({ where: { id, companyId: actor.companyId } });
      await this.audit.recordChange(tx, actor, {
        action: 'REMOVE_FILE',
        entity: 'asset',
        entityId: assetId,
        before: describe(document),
      });
      return document;
    });
    await this.storage.remove(storageKey);
  }

  private async find(tx: Tx, user: SessionUser, assetId: string, id: string) {
    await this.assets.findVisible(tx, user, assetId);
    const document = await tx.assetDocument.findFirst({
      where: { id, assetId, companyId: user.company.id },
    });
    if (!document) throw new AppException('NOT_FOUND');
    return document;
  }
}
