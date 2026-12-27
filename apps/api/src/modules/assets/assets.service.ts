import {
  ASSET_STATUSES,
  isEditableStatus,
  type AssetDetail,
  type AssetInput,
  type AssetList,
  type AssetQuery,
  type AssetStatus,
  type SessionUser,
  type StickerPrint,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Asset, Prisma } from '../../generated/prisma/client.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { formatCode, nextCode } from '../master/code-counter.js';
import {
  ASSET_DETAIL_INCLUDE,
  ASSET_ROW_INCLUDE,
  toAssetDetail,
  toAssetRow,
} from './asset-mapper.js';
import { assetScope, departmentIdsOf } from './asset-scope.js';

/** Where an asset is and who has it. A change of any of these starts a new history line. */
const PLACE_COLUMNS = ['departmentId', 'locationId', 'employeeId'] as const;

/** DATE columns need a Date; the form sends 2026-12-22. */
export const toColumns = ({ purchaseDate, warrantyEnd, amcEnd, ...input }: AssetInput) => ({
  ...input,
  purchaseDate: purchaseDate ? new Date(purchaseDate) : null,
  warrantyEnd: warrantyEnd ? new Date(warrantyEnd) : null,
  amcEnd: amcEnd ? new Date(amcEnd) : null,
});

@Injectable()
export class AssetsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  list(user: SessionUser, query: AssetQuery): Promise<AssetList> {
    return this.db.forCompany(user.company.id, async (tx) => {
      const base: Prisma.AssetWhereInput = {
        AND: [await assetScope(tx, user), this.toFilter(query)],
      };
      const items = await tx.asset.findMany({
        where: query.status ? { AND: [base, { status: { in: query.status } }] } : base,
        include: ASSET_ROW_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      const byStatus = await tx.asset.groupBy({ by: ['status'], where: base, _count: true });
      const byDepartment = await tx.asset.groupBy({ by: ['departmentId'], where: base });

      const counted = new Map(byStatus.map((row) => [row.status, row._count]));
      const statusCounts = Object.fromEntries(
        ASSET_STATUSES.map((status) => [status, counted.get(status) ?? 0]),
      ) as Record<AssetStatus, number>;
      const chosen = new Set(query.status ?? ASSET_STATUSES);
      return {
        items: items.map(toAssetRow),
        total: [...chosen].reduce((sum, status) => sum + statusCounts[status], 0),
        statusCounts,
        departmentCount: byDepartment.length,
      };
    });
  }

  find(user: SessionUser, assetCode: string): Promise<AssetDetail> {
    return this.db.forCompany(user.company.id, async (tx) => {
      const asset = await tx.asset.findFirst({
        where: { AND: [await assetScope(tx, user), { assetCode }] },
        include: ASSET_DETAIL_INCLUDE,
      });
      if (!asset) throw new AppException('NOT_FOUND');
      return toAssetDetail(asset);
    });
  }

  /** Only a preview for the form: somebody else may take the number first. */
  previewCode(companyId: string, categoryId: string): Promise<{ code: string }> {
    return this.db.forCompany(companyId, async (tx) => {
      const { codePrefix: prefix } = await this.findCategory(tx, companyId, categoryId);
      const counter = await tx.codeCounter.findUnique({
        where: { companyId_prefix: { companyId, prefix } },
      });
      return { code: formatCode(prefix, (counter?.lastValue ?? 0) + 1) };
    });
  }

  create(actor: Actor, input: AssetInput): Promise<{ id: string; assetCode: string }> {
    const { companyId } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      await this.assertMayUseDepartment(tx, actor.user, input.departmentId);
      await this.assertLocation(tx, companyId, input);
      await this.assertParent(tx, actor.user, input.parentAssetId);
      await this.assertSerialIsFree(tx, companyId, input.serialNo);
      const { codePrefix } = await this.findCategory(tx, companyId, input.categoryId);

      const asset = await tx.asset.create({
        data: {
          ...toColumns(input),
          companyId,
          assetCode: await nextCode(tx, companyId, codePrefix),
        },
      });
      await this.startAssignment(tx, actor, asset);
      await this.audit.recordChange(tx, actor, {
        action: 'CREATE',
        entity: 'asset',
        entityId: asset.id,
        after: asset,
      });
      return { id: asset.id, assetCode: asset.assetCode };
    });
  }

  update(actor: Actor, id: string, input: AssetInput): Promise<{ id: string; assetCode: string }> {
    const { companyId } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const before = await this.findVisible(tx, actor.user, id);
      if (before.status === 'SCRAPPED') throw new AppException('FORBIDDEN');
      await this.assertStays(tx, before, input);
      if (input.departmentId !== before.departmentId) {
        await this.assertMayUseDepartment(tx, actor.user, input.departmentId);
        // SRS section 6: an asset does not move to another department during a repair.
        const openTickets = await tx.ticket.count({
          where: { companyId, assetId: id, status: { not: 'CLOSED' } },
        });
        if (openTickets > 0) throw new AppException('ASSET_HAS_OPEN_TICKET');
      }
      await this.assertLocation(tx, companyId, input);
      if (input.parentAssetId !== before.parentAssetId) {
        await this.assertParent(tx, actor.user, input.parentAssetId, id);
      }

      await this.assertSerialIsFree(tx, companyId, input.serialNo, id);

      const { status, ...columns } = toColumns(input);
      const after = await tx.asset.update({
        where: { companyId_id: { companyId, id } },
        // While it is under repair, only the ticket changes the status.
        data: isEditableStatus(before.status) ? { ...columns, status } : columns,
      });
      await this.recordPlace(tx, actor, before, after);
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'asset',
        entityId: id,
        before,
        after,
      });
      return { id, assetCode: after.assetCode };
    });
  }

  /** The browser prints. This only remembers who printed which stickers. */
  recordStickerPrint(actor: Actor, print: StickerPrint): Promise<void> {
    return this.db.forCompany(actor.companyId, async (tx) => {
      const codes = [...new Set(print.codes)];
      const found = await tx.asset.count({
        where: { AND: [await assetScope(tx, actor.user), { assetCode: { in: codes } }] },
      });
      if (found !== codes.length) throw new AppException('NOT_FOUND');
      await this.audit.recordChange(tx, actor, {
        action: 'PRINT_STICKERS',
        entity: 'asset',
        after: { ...print, codes: codes.join(', ') },
      });
    });
  }

  /** The asset, if this user may see it. */
  async findVisible(tx: Tx, user: SessionUser, id: string): Promise<Asset> {
    const asset = await tx.asset.findFirst({
      where: { AND: [await assetScope(tx, user), { id }] },
    });
    if (!asset) throw new AppException('NOT_FOUND');
    return asset;
  }

  /**
   * FR-25: another department or another user goes through a transfer, with an approval. Giving an
   * unused asset to its first user is no transfer. Companies without that module change it here.
   */
  private async assertStays(tx: Tx, before: Asset, input: AssetInput): Promise<void> {
    const { companyId, id: assetId } = before;
    const hasNewUser = input.employeeId !== before.employeeId;
    const lent = await tx.assetLoan.count({ where: { companyId, assetId, returnedAt: null } });
    if (lent > 0 && (hasNewUser || input.status !== before.status)) {
      throw new AppException('ASSET_IS_LENT');
    }
    const isMove =
      input.departmentId !== before.departmentId || (hasNewUser && before.employeeId !== null);
    if (!isMove) return;
    const switchedOff = await tx.companyModule.count({
      where: { companyId, module: 'transfer', enabled: false },
    });
    if (switchedOff === 0) throw new AppException('ASSET_NEEDS_TRANSFER');
  }

  private async assertMayUseDepartment(tx: Tx, user: SessionUser, departmentId: string) {
    const { dataScope } = user.role;
    if (dataScope === 'ALL') return;
    const isAllowed =
      dataScope === 'DEPARTMENT' && (await departmentIdsOf(tx, user)).includes(departmentId);
    if (!isAllowed) throw new AppException('FORBIDDEN');
  }

  private toFilter({ search, departmentId, codes }: AssetQuery): Prisma.AssetWhereInput {
    const contains = { contains: search, mode: 'insensitive' } as const;
    return {
      departmentId,
      ...(codes && { assetCode: { in: codes } }),
      ...(search && {
        OR: [
          { name: contains },
          { assetCode: contains },
          { brand: contains },
          { model: contains },
          { serialNo: contains },
          { location: { name: contains } },
          { employee: { name: contains } },
        ],
      }),
    };
  }

  /** Ends the current history line and starts a new one, when the place or the user is another. */
  async recordPlace(tx: Tx, actor: Actor, before: Asset, after: Asset): Promise<void> {
    if (PLACE_COLUMNS.every((column) => before[column] === after[column])) return;
    await tx.assetAssignment.updateMany({
      where: { companyId: actor.companyId, assetId: after.id, endedAt: null },
      data: { endedAt: new Date() },
    });
    await this.startAssignment(tx, actor, after);
  }

  private async startAssignment(tx: Tx, { companyId, user }: Actor, asset: Asset): Promise<void> {
    await tx.assetAssignment.create({
      data: {
        companyId,
        assetId: asset.id,
        departmentId: asset.departmentId,
        locationId: asset.locationId,
        employeeId: asset.employeeId,
        assignedById: user.id,
      },
    });
  }

  private async findCategory(tx: Tx, companyId: string, id: string) {
    const category = await tx.category.findUnique({ where: { companyId_id: { companyId, id } } });
    if (!category) throw new AppException('VALIDATION_FAILED', { categoryId: 'unknown' });
    return category;
  }

  private async assertLocation(
    tx: Tx,
    companyId: string,
    { locationId, branchId }: AssetInput,
  ): Promise<void> {
    if (!locationId) return;
    const found = await tx.location.count({ where: { companyId, id: locationId, branchId } });
    if (!found) throw new AppException('VALIDATION_FAILED', { locationId: 'not in this branch' });
  }

  /** The same comparison as the unique index, which stops two people who save at the same moment. */
  private async assertSerialIsFree(
    tx: Tx,
    companyId: string,
    serialNo: string | null,
    ownId: string | null = null,
  ): Promise<void> {
    if (!serialNo) return;
    const others = await tx.$queryRaw<unknown[]>`
      SELECT 1 FROM assets
      WHERE company_id = ${companyId}::uuid
        AND lower(regexp_replace(serial_no, '\\s+', ' ', 'g')) =
            lower(regexp_replace(${serialNo}, '\\s+', ' ', 'g'))
        AND id IS DISTINCT FROM ${ownId}::uuid
      LIMIT 1`;
    if (others.length > 0) throw new AppException('SERIAL_NUMBER_EXISTS');
  }

  /** One level only: a monitor belongs to a PC, and the PC belongs to nothing. */
  private async assertParent(
    tx: Tx,
    user: SessionUser,
    parentId: string | null,
    id?: string,
  ): Promise<void> {
    if (!parentId) return;
    const parent = await this.findVisible(tx, user, parentId);
    const hasParts =
      id !== undefined &&
      (await tx.asset.count({ where: { companyId: user.company.id, parentAssetId: id } })) > 0;
    if (parent.id === id || parent.parentAssetId || hasParts) {
      throw new AppException('VALIDATION_FAILED', { parentAssetId: 'only one level is possible' });
    }
  }
}
