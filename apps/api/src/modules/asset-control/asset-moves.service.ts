import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import type { Tx } from '../../database/database.service.js';
import type { Asset, AssetStatus, Prisma } from '../../generated/prisma/client.js';
import { AssetsService } from '../assets/assets.service.js';
import { AuditService, type Actor } from '../audit/audit.service.js';

/** In stock, and nobody is doing anything with it. */
export const FREE_IN_STOCK = {
  status: 'IN_STOCK',
  tickets: { none: { status: { not: 'CLOSED' } } },
  gatePasses: { none: { returnedAt: null } },
  loans: { none: { returnedAt: null } },
  transfers: { none: { status: { in: ['PENDING', 'APPROVED'] } } },
  scraps: { none: { status: 'PENDING' } },
} satisfies Prisma.AssetWhereInput;

/** The rules that transfer, standby and scrap have in common. */
@Injectable()
export class AssetMovesService {
  constructor(
    private readonly assets: AssetsService,
    private readonly audit: AuditService,
  ) {}

  findAsset(tx: Tx, companyId: string, id: string): Promise<Asset> {
    return tx.asset.findUniqueOrThrow({ where: { companyId_id: { companyId, id } } });
  }

  /** The asset can go somewhere else: no repair, not outside, and nobody else is moving it. */
  async assertFree(tx: Tx, { companyId, id: assetId, status }: Asset, ownRequestId?: string) {
    if (status === 'SCRAPPED') throw new AppException('ASSET_IS_SCRAPPED');
    const openTickets = await tx.ticket.count({
      where: { companyId, assetId, status: { not: 'CLOSED' } },
    });
    // SRS section 6, rule 5.
    if (openTickets > 0) throw new AppException('ASSET_HAS_OPEN_TICKET');
    const outside = await tx.gatePass.count({ where: { companyId, assetId, returnedAt: null } });
    if (outside > 0) throw new AppException('ASSET_IS_OUTSIDE');
    const lent = await tx.assetLoan.count({ where: { companyId, assetId, returnedAt: null } });
    if (lent > 0) throw new AppException('ASSET_IS_LENT');
    await this.assertNoRequest(tx, companyId, assetId, ownRequestId);
  }

  async assertNoRequest(tx: Tx, companyId: string, assetId: string, ownRequestId?: string) {
    const other = { companyId, assetId, ...(ownRequestId && { id: { not: ownRequestId } }) };
    const requests =
      (await tx.assetTransfer.count({
        where: { ...other, status: { in: ['PENDING', 'APPROVED'] } },
      })) + (await tx.assetScrap.count({ where: { ...other, status: 'PENDING' } }));
    if (requests > 0) throw new AppException('ASSET_HAS_REQUEST');
  }

  /** Changes place, user or status, and writes the history of the asset and the audit log. */
  async move(
    tx: Tx,
    actor: Actor,
    before: Asset,
    data: Partial<
      Pick<Asset, 'branchId' | 'departmentId' | 'locationId' | 'employeeId'> & {
        parentAssetId: null;
        status: AssetStatus;
      }
    >,
  ): Promise<Asset> {
    const { companyId } = actor;
    const after = await tx.asset.update({
      where: { companyId_id: { companyId, id: before.id } },
      data,
    });
    await this.assets.recordPlace(tx, actor, before, after);
    await this.audit.recordChange(tx, actor, {
      action: 'UPDATE',
      entity: 'asset',
      entityId: before.id,
      before,
      after,
    });
    return after;
  }
}
