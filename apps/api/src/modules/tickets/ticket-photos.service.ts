import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import { MAX_TICKET_PHOTOS, type SessionUser, type TicketPhotoInput } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { TicketPhoto } from '../../generated/prisma/client.js';
import type { Actor } from '../audit/audit.service.js';
import { detectFileType, FILE_EXTENSIONS } from '../storage/file-type.js';
import { StorageService } from '../storage/storage.service.js';
import { readFileName, type UploadedDocument } from '../storage/uploaded-file.js';
import { ticketScope } from './ticket-scope.js';
import { TicketWorkflowService } from './ticket-workflow.service.js';

/** Photos of the problem, and of the machine before and after the repair. */
@Injectable()
export class TicketPhotosService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: StorageService,
    private readonly workflow: TicketWorkflowService,
  ) {}

  async add(
    actor: Actor,
    ticketId: string,
    { type, clientKey }: TicketPhotoInput,
    file: UploadedDocument | undefined,
  ): Promise<{ id: string }> {
    const mimeType = file && detectFileType(file.buffer);
    if (!mimeType || mimeType === 'application/pdf') throw new AppException('FILE_NOT_ALLOWED');
    const { companyId, user } = actor;
    const sentBefore = await this.findSent(companyId, ticketId, clientKey);
    if (sentBefore) return sentBefore;
    const storageKey = `${companyId}/${randomUUID()}.${FILE_EXTENSIONS[mimeType]}`;
    await this.storage.save(storageKey, file.buffer);
    try {
      return await this.db.forCompany(companyId, async (tx) => {
        await this.assertMayChange(tx, actor, ticketId, type);
        const count = await tx.ticketPhoto.count({ where: { companyId, ticketId } });
        if (count >= MAX_TICKET_PHOTOS) throw new AppException('NOT_POSSIBLE_NOW');
        const photo = await tx.ticketPhoto.create({
          data: {
            companyId,
            ticketId,
            type,
            fileName: readFileName(file),
            storageKey,
            mimeType,
            sizeBytes: file.buffer.length,
            uploadedById: user.id,
            clientKey,
          },
        });
        return { id: photo.id };
      });
    } catch (error) {
      await this.storage.remove(storageKey);
      const sentNow = await this.findSent(companyId, ticketId, clientKey);
      if (sentNow) return sentNow;
      throw error;
    }
  }

  /** The answer to the first try got lost, so the phone sends the same photo again. */
  private async findSent(companyId: string, ticketId: string, clientKey: string | undefined) {
    if (!clientKey) return null;
    return this.db.forCompany(companyId, (tx) =>
      tx.ticketPhoto.findFirst({
        where: { companyId, ticketId, clientKey },
        select: { id: true },
      }),
    );
  }

  async open(
    user: SessionUser,
    ticketId: string,
    id: string,
  ): Promise<{ photo: TicketPhoto; content: Readable }> {
    const photo = await this.db.forCompany(user.company.id, async (tx) =>
      tx.ticketPhoto.findFirst({
        where: { id, companyId: user.company.id, ticketId, ticket: await ticketScope(tx, user) },
      }),
    );
    if (!photo) throw new AppException('NOT_FOUND');
    return { photo, content: await this.storage.open(photo.storageKey) };
  }

  /** For a wrong picture in the report. The photo of the problem stays. */
  async remove(actor: Actor, ticketId: string, id: string): Promise<void> {
    const { companyId } = actor;
    const { storageKey } = await this.db.forCompany(companyId, async (tx) => {
      await this.workflow.claim(tx, actor, ticketId, 'EDIT_REPORT');
      const photo = await tx.ticketPhoto.findFirst({
        where: { id, companyId, ticketId, type: { not: 'PROBLEM' } },
      });
      if (!photo) throw new AppException('NOT_FOUND');
      return tx.ticketPhoto.delete({ where: { id, companyId } });
    });
    await this.storage.remove(storageKey);
  }

  /** Who raised the ticket shows the problem. The technician shows the work. */
  private async assertMayChange(
    tx: Tx,
    actor: Actor,
    ticketId: string,
    type: TicketPhotoInput['type'],
  ) {
    if (type !== 'PROBLEM') {
      await this.workflow.claim(tx, actor, ticketId, 'EDIT_REPORT');
      return;
    }
    const { companyId, user } = actor;
    const ticket = await tx.ticket.findFirst({
      where: { id: ticketId, companyId, raisedById: user.id },
    });
    if (!ticket) throw new AppException('NOT_FOUND');
    if (ticket.status === 'CLOSED') throw new AppException('NOT_POSSIBLE_NOW');
  }
}
