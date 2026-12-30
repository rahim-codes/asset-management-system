import {
  AUDIT_ITEM_FILTERS,
  type AuditItemFilter,
  type AuditItemList,
  type AuditItemQuery,
  type AuditItemRow,
  type AuditResult,
  type AuditScanInput,
  type PhysicalAuditInput,
  type PhysicalAuditList,
  type PhysicalAuditQuery,
  type PhysicalAuditRow,
  type SessionUser,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { assetScope, departmentIdsOf } from '../assets/asset-scope.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { nextCode } from '../master/code-counter.js';

const name = { select: { name: true } } as const;
const ref = { select: { id: true, name: true } } as const;

const AUDIT_INCLUDE = {
  branch: name,
  department: ref,
  location: ref,
  category: { select: { name: true, nameBn: true } },
  createdBy: name,
  closedBy: name,
} satisfies Prisma.PhysicalAuditInclude;
type AuditSource = Prisma.PhysicalAuditGetPayload<{ include: typeof AUDIT_INCLUDE }>;

const ITEM_INCLUDE = {
  asset: { select: { assetCode: true, name: true, employee: name } },
  department: name,
  location: name,
  foundDepartment: name,
  foundLocation: name,
  scannedBy: name,
} satisfies Prisma.PhysicalAuditItemInclude;
type ItemSource = Prisma.PhysicalAuditItemGetPayload<{ include: typeof ITEM_INCLUDE }>;

export const placeText = (...parts: ({ name: string } | null)[]) =>
  parts.flatMap((part) => part?.name ?? []).join(', ');

const toItem = (item: ItemSource): AuditItemRow => ({
  id: item.id,
  asset: { assetCode: item.asset.assetCode, name: item.asset.name },
  isExpected: item.isExpected,
  result: item.result,
  place: placeText(item.department, item.location),
  user: item.asset.employee?.name ?? null,
  foundAt: placeText(item.foundDepartment, item.foundLocation) || null,
  gatePassNo: item.gatePassNo,
  scannedBy: item.scannedBy?.name ?? null,
  scannedAt: item.scannedAt?.toISOString() ?? null,
});

/** The clock of a phone can be wrong, but a scan is never before the audit and never later than now. */
function scanTime(scannedAt: string | undefined, begin: Date): Date {
  const now = Date.now();
  const time = scannedAt ? Date.parse(scannedAt) : now;
  return new Date(Math.min(Math.max(time, begin.getTime()), now));
}

/** FR-33: what should be there, what is there, and what is somewhere else. */
@Injectable()
export class PhysicalAuditsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  list(user: SessionUser, query: PhysicalAuditQuery): Promise<PhysicalAuditList> {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    return this.db.forCompany(user.company.id, async (tx) => {
      const where: Prisma.PhysicalAuditWhereInput = {
        AND: [
          await this.scope(tx, user),
          { status: query.status },
          query.search ? { OR: [{ auditNo: contains }, { title: contains }] } : {},
        ],
      };
      const audits = await tx.physicalAudit.findMany({
        where,
        include: AUDIT_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return {
        items: await this.toRows(tx, user.company.id, audits),
        total: await tx.physicalAudit.count({ where }),
      };
    });
  }

  find(user: SessionUser, auditNo: string): Promise<PhysicalAuditRow> {
    return this.db.forCompany(user.company.id, async (tx) => {
      const audit = await this.findVisible(tx, user, { auditNo });
      return (await this.toRows(tx, user.company.id, [audit]))[0]!;
    });
  }

  items(user: SessionUser, auditNo: string, query: AuditItemQuery): Promise<AuditItemList> {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    return this.db.forCompany(user.company.id, async (tx) => {
      const { id: auditId } = await this.findVisible(tx, user, { auditNo });
      const where: Prisma.PhysicalAuditItemWhereInput = {
        companyId: user.company.id,
        auditId,
        ...(query.result && { result: query.result === 'WAITING' ? null : query.result }),
        ...(query.search && {
          asset: { OR: [{ name: contains }, { assetCode: contains }] },
        }),
      };
      const items = await tx.physicalAuditItem.findMany({
        where,
        include: ITEM_INCLUDE,
        // The last scan first, so the person sees that it worked.
        orderBy: [{ scannedAt: { sort: 'desc', nulls: 'last' } }, { asset: { assetCode: 'asc' } }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return { items: items.map(toItem), total: await tx.physicalAuditItem.count({ where }) };
    });
  }

  /** Writes down today what should be where. A later transfer does not change the list. */
  create(actor: Actor, { title, ...area }: PhysicalAuditInput): Promise<{ auditNo: string }> {
    const { companyId, user } = actor;
    return this.db.forCompany(
      companyId,
      async (tx) => {
        const { dataScope } = user.role;
        if (dataScope !== 'ALL') {
          const own = dataScope === 'DEPARTMENT' ? await departmentIdsOf(tx, user) : [];
          if (!area.departmentId || !own.includes(area.departmentId)) {
            throw new AppException('FORBIDDEN');
          }
        }
        const assets = await tx.asset.findMany({
          where: {
            AND: [
              await assetScope(tx, user),
              { status: { not: 'SCRAPPED' } },
              Object.fromEntries(Object.entries(area).filter(([, id]) => id)),
            ],
          },
          select: { id: true, departmentId: true, locationId: true },
        });
        if (assets.length === 0) {
          throw new AppException('VALIDATION_FAILED', { departmentId: 'no assets' });
        }
        const audit = await tx.physicalAudit.create({
          data: {
            ...area,
            companyId,
            title,
            auditNo: await nextCode(tx, companyId, 'AU'),
            createdById: user.id,
          },
        });
        await tx.physicalAuditItem.createMany({
          data: assets.map(({ id: assetId, departmentId, locationId }) => ({
            companyId,
            auditId: audit.id,
            assetId,
            departmentId,
            locationId,
          })),
        });
        await this.audit.recordChange(tx, actor, {
          action: 'CREATE',
          entity: 'physical-audit',
          entityId: audit.id,
          after: { name: `${audit.auditNo}, ${title}` },
        });
        return { auditNo: audit.auditNo };
      },
      { timeoutMs: 60_000 },
    );
  }

  /** The same asset can be scanned again, for example after somebody put it back. */
  scan(actor: Actor, id: string, input: AuditScanInput): Promise<AuditItemRow> {
    const { companyId, user } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const audit = await this.findVisible(tx, user, { id });
      if (audit.status !== 'OPEN') throw new AppException('NOT_POSSIBLE_NOW');
      const { code: assetCode, departmentId, locationId } = input;
      const asset = await tx.asset.findUnique({
        where: { companyId_assetCode: { companyId, assetCode } },
      });
      if (!asset) throw new AppException('NOT_FOUND');
      if (asset.status === 'SCRAPPED') throw new AppException('ASSET_IS_SCRAPPED');
      await this.assertPlace(tx, companyId, input);

      const auditId_assetId = { auditId: id, assetId: asset.id };
      const listed = await tx.physicalAuditItem.findUnique({
        where: { auditId_assetId },
        include: ITEM_INCLUDE,
      });
      const scannedAt = scanTime(input.scannedAt, audit.createdAt);
      // It waited on a phone, and somebody scanned the asset after that. The newest scan counts.
      if (input.scannedAt && listed?.scannedAt && listed.scannedAt > scannedAt) {
        return toItem(listed);
      }
      const home = listed ?? asset;
      const isElsewhere =
        (departmentId !== null && departmentId !== home.departmentId) ||
        (locationId !== null && home.locationId !== null && locationId !== home.locationId);
      const result: AuditResult = isElsewhere ? 'WRONG_PLACE' : 'FOUND';
      const seen = {
        result,
        foundDepartmentId: departmentId,
        foundLocationId: locationId,
        scannedById: user.id,
        scannedAt,
      };
      const item = await tx.physicalAuditItem.upsert({
        where: { auditId_assetId, companyId },
        create: {
          ...seen,
          companyId,
          auditId: id,
          assetId: asset.id,
          isExpected: false,
          departmentId: asset.departmentId,
          locationId: asset.locationId,
        },
        update: seen,
        include: ITEM_INCLUDE,
      });
      return toItem(item);
    });
  }

  /** What was not scanned is missing now. */
  close(actor: Actor, id: string): Promise<void> {
    return this.end(actor, id, 'CLOSED', async (tx) => {
      const { companyId } = actor;
      // An asset that was scrapped since then is not missing.
      const waiting: Prisma.PhysicalAuditItemWhereInput = {
        companyId,
        auditId: id,
        result: null,
        asset: { status: { not: 'SCRAPPED' } },
      };
      const passes = await tx.gatePass.findMany({
        where: { companyId, returnedAt: null, asset: { auditItems: { some: waiting } } },
        select: { assetId: true, gatePassNo: true },
      });
      for (const { assetId, gatePassNo } of passes) {
        await tx.physicalAuditItem.updateMany({
          where: { ...waiting, assetId },
          data: { gatePassNo },
        });
      }
      await tx.physicalAuditItem.updateMany({ where: waiting, data: { result: 'MISSING' } });
    });
  }

  cancel(actor: Actor, id: string): Promise<void> {
    return this.end(actor, id, 'CANCELLED');
  }

  private async end(
    actor: Actor,
    id: string,
    status: 'CLOSED' | 'CANCELLED',
    before?: (tx: Tx) => Promise<void>,
  ): Promise<void> {
    const { companyId, user } = actor;
    await this.db.forCompany(companyId, async (tx) => {
      const { auditNo, title } = await this.findVisible(tx, user, { id });
      const { count } = await tx.physicalAudit.updateMany({
        where: { companyId, id, status: 'OPEN' },
        data: { status, closedById: user.id, closedAt: new Date() },
      });
      if (count === 0) throw new AppException('NOT_POSSIBLE_NOW');
      await before?.(tx);
      const label = { name: `${auditNo}, ${title}` };
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'physical-audit',
        entityId: id,
        before: { ...label, status: 'OPEN' },
        after: { ...label, status },
      });
    });
  }

  private async assertPlace(
    tx: Tx,
    companyId: string,
    { departmentId, locationId }: AuditScanInput,
  ): Promise<void> {
    if (departmentId && !(await tx.department.count({ where: { companyId, id: departmentId } }))) {
      throw new AppException('VALIDATION_FAILED', { departmentId: 'unknown' });
    }
    if (locationId && !(await tx.location.count({ where: { companyId, id: locationId } }))) {
      throw new AppException('VALIDATION_FAILED', { locationId: 'unknown' });
    }
  }

  private async findVisible(
    tx: Tx,
    user: SessionUser,
    where: Prisma.PhysicalAuditWhereInput,
  ): Promise<AuditSource> {
    const audit = await tx.physicalAudit.findFirst({
      where: { AND: [await this.scope(tx, user), where] },
      include: AUDIT_INCLUDE,
    });
    if (!audit) throw new AppException('NOT_FOUND');
    return audit;
  }

  private async toRows(
    tx: Tx,
    companyId: string,
    audits: AuditSource[],
  ): Promise<PhysicalAuditRow[]> {
    const groups = await tx.physicalAuditItem.groupBy({
      by: ['auditId', 'result'],
      where: { companyId, auditId: { in: audits.map(({ id }) => id) } },
      _count: true,
    });
    return audits.map((audit) => ({
      id: audit.id,
      auditNo: audit.auditNo,
      title: audit.title,
      status: audit.status,
      branch: audit.branch?.name ?? null,
      department: audit.department,
      location: audit.location,
      category: audit.category,
      createdBy: audit.createdBy.name,
      createdAt: audit.createdAt.toISOString(),
      closedBy: audit.closedBy?.name ?? null,
      closedAt: audit.closedAt?.toISOString() ?? null,
      counts: Object.fromEntries(
        AUDIT_ITEM_FILTERS.map((filter) => [
          filter,
          groups.find(
            ({ auditId, result }) => auditId === audit.id && (result ?? 'WAITING') === filter,
          )?._count ?? 0,
        ]),
      ) as Record<AuditItemFilter, number>,
    }));
  }

  /** Others than the whole company see only the audits of their departments. */
  private async scope(tx: Tx, user: SessionUser): Promise<Prisma.PhysicalAuditWhereInput> {
    const companyId = user.company.id;
    const { dataScope } = user.role;
    if (dataScope === 'ALL') return { companyId };
    const ids = dataScope === 'DEPARTMENT' ? await departmentIdsOf(tx, user) : [];
    return { companyId, departmentId: { in: ids } };
  }
}
