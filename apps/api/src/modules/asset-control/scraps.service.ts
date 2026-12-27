import {
  SCRAP_STATUSES,
  type RequestDecisionInput,
  type ScrapAction,
  type ScrapInput,
  type ScrapList,
  type ScrapQuery,
  type ScrapRow,
  type ScrapSaleInput,
  type ScrapStatus,
  type SessionUser,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { dayInDhaka, toDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { assetScope } from '../assets/asset-scope.js';
import { AssetsService } from '../assets/assets.service.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { nextCode } from '../master/code-counter.js';
import { RequestAlertsService } from '../notifications/request-alerts.service.js';
import { AssetMovesService } from './asset-moves.service.js';

const name = { select: { name: true } } as const;
const SCRAP_INCLUDE = {
  asset: {
    select: {
      id: true,
      assetCode: true,
      name: true,
      purchasePrice: true,
      department: name,
    },
  },
  requestedBy: name,
  decidedBy: name,
} satisfies Prisma.AssetScrapInclude;
type ScrapSource = Prisma.AssetScrapGetPayload<{ include: typeof SCRAP_INCLUDE }>;

const factsOf = ({ scrapNo, asset, reason, note }: ScrapSource) => ({
  kind: 'scrap' as const,
  no: scrapNo,
  about: `${asset.name} (${asset.assetCode}), ${asset.department.name}`,
  scrapReason: reason,
  reason: note,
});

/** FR-32: the end of an asset, with a reason, a yes from somebody else, and what it was sold for. */
@Injectable()
export class ScrapsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly assets: AssetsService,
    private readonly moves: AssetMovesService,
    private readonly alerts: RequestAlertsService,
  ) {}

  list(user: SessionUser, query: ScrapQuery): Promise<ScrapList> {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    return this.db.forCompany(user.company.id, async (tx) => {
      const base: Prisma.AssetScrapWhereInput = {
        AND: [
          await this.scope(tx, user),
          query.search
            ? {
                OR: [
                  { scrapNo: contains },
                  { asset: { name: contains } },
                  { asset: { assetCode: contains } },
                  { buyer: contains },
                ],
              }
            : {},
        ],
      };
      const grouped = await tx.assetScrap.groupBy({
        by: ['status'],
        where: base,
        _count: true,
        _sum: { salePrice: true },
      });
      const counts = Object.fromEntries(
        SCRAP_STATUSES.map((status) => [
          status,
          grouped.find((row) => row.status === status)?._count ?? 0,
        ]),
      ) as Record<ScrapStatus, number>;
      const items = await tx.assetScrap.findMany({
        where: { AND: [base, query.status ? { status: query.status } : {}] },
        include: SCRAP_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      const approved = grouped.find((row) => row.status === 'APPROVED');
      return {
        items: await this.toRows(tx, user, items),
        total: query.status
          ? counts[query.status]
          : Object.values(counts).reduce((sum, count) => sum + count, 0),
        counts,
        soldFor: approved?._sum.salePrice?.toString() ?? '0',
      };
    });
  }

  async countWaiting(tx: Tx, user: SessionUser): Promise<number> {
    if (!user.permissions.includes('scrap.approve')) return 0;
    return tx.assetScrap.count({
      where: {
        AND: [await this.scope(tx, user), { status: 'PENDING', requestedById: { not: user.id } }],
      },
    });
  }

  create(actor: Actor, { assetId, reason, note }: ScrapInput): Promise<{ scrapNo: string }> {
    const { companyId, user } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const asset = await this.assets.findVisible(tx, user, assetId);
      await this.moves.assertFree(tx, asset);
      const scrap = await tx.assetScrap.create({
        data: {
          companyId,
          scrapNo: await nextCode(tx, companyId, 'SC'),
          assetId,
          reason,
          note,
          requestedById: user.id,
        },
      });
      await this.audit.recordChange(tx, actor, {
        action: 'CREATE',
        entity: 'scrap',
        entityId: scrap.id,
        after: { name: scrap.scrapNo, assetCode: asset.assetCode, reason, note },
      });
      const row = await tx.assetScrap.findUniqueOrThrow({
        where: { id: scrap.id, companyId },
        include: SCRAP_INCLUDE,
      });
      await this.alerts.ask(tx, actor, factsOf(row), [asset.departmentId]);
      return { scrapNo: scrap.scrapNo };
    });
  }

  decide(actor: Actor, id: string, { isApproved, note }: RequestDecisionInput): Promise<void> {
    return this.run(actor, id, 'DECIDE', async (tx, { assetId }) => {
      const { companyId } = actor;
      if (isApproved) {
        const asset = await this.moves.findAsset(tx, companyId, assetId);
        await this.moves.assertFree(tx, asset, id);
        // A monitor of a scrapped PC is an asset of its own from now on.
        const parts = await tx.asset.findMany({ where: { companyId, parentAssetId: assetId } });
        for (const part of parts) await this.moves.move(tx, actor, part, { parentAssetId: null });
        await this.moves.move(tx, actor, asset, { employeeId: null, status: 'SCRAPPED' });
      }
      return {
        status: isApproved ? 'APPROVED' : 'REJECTED',
        decidedById: actor.user.id,
        decidedAt: new Date(),
        decisionNote: note,
      };
    });
  }

  cancel(actor: Actor, id: string): Promise<void> {
    return this.run(actor, id, 'CANCEL', () => Promise.resolve({ status: 'CANCELLED' }));
  }

  /** Can be corrected later. The audit log keeps the old amount. */
  sell(actor: Actor, id: string, { price, buyer, soldOn }: ScrapSaleInput): Promise<void> {
    if (soldOn > dayInDhaka()) {
      throw new AppException('VALIDATION_FAILED', { soldOn: 'in the future' });
    }
    return this.run(actor, id, 'SELL', () =>
      Promise.resolve({ salePrice: price, buyer, soldOn: new Date(soldOn) }),
    );
  }

  private async run(
    actor: Actor,
    id: string,
    action: ScrapAction,
    step: (tx: Tx, row: ScrapSource) => Promise<Prisma.AssetScrapUncheckedUpdateManyInput>,
  ): Promise<void> {
    const { companyId, user } = actor;
    await this.db.forCompany(companyId, async (tx) => {
      const row = await tx.assetScrap.findFirst({
        where: { AND: [await this.scope(tx, user), { id }] },
        include: SCRAP_INCLUDE,
      });
      if (!row) throw new AppException('NOT_FOUND');
      if (!this.actionsFor(row, user).includes(action)) {
        const isPending = row.status === 'PENDING';
        const isOwn = action === 'DECIDE' && row.requestedById === user.id;
        if (isOwn && isPending) throw new AppException('OWN_REQUEST');
        const isWrongTime = action === 'SELL' ? row.status !== 'APPROVED' : !isPending;
        throw new AppException(isWrongTime ? 'NOT_POSSIBLE_NOW' : 'FORBIDDEN');
      }
      const data = await step(tx, row);
      const { count } = await tx.assetScrap.updateMany({
        where: { companyId, id, status: row.status },
        data,
      });
      if (count === 0) throw new AppException('NOT_POSSIBLE_NOW');
      const pick = ({ status, salePrice, buyer, soldOn }: typeof data | ScrapSource) => ({
        name: row.scrapNo,
        assetCode: row.asset.assetCode,
        status,
        salePrice,
        buyer,
        soldOn,
      });
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'scrap',
        entityId: id,
        before: pick(row),
        after: { ...pick({ ...row, ...data } as ScrapSource), note: data.decisionNote },
      });
      if (action === 'DECIDE') {
        const reason = (data.decisionNote as string | null) ?? row.note;
        await this.alerts.answer(
          tx,
          actor,
          { ...factsOf(row), reason },
          {
            requestedById: row.requestedById,
            isApproved: data.status === 'APPROVED',
          },
        );
      }
    });
  }

  private actionsFor(row: ScrapSource, { id, permissions }: SessionUser): ScrapAction[] {
    const actions: ScrapAction[] = [];
    if (row.status === 'PENDING') {
      const isMine = row.requestedById === id;
      if (!isMine && permissions.includes('scrap.approve')) actions.push('DECIDE');
      if (isMine) actions.push('CANCEL');
    }
    if (row.status === 'APPROVED' && permissions.includes('scrap.add')) actions.push('SELL');
    return actions;
  }

  private async toRows(tx: Tx, user: SessionUser, rows: ScrapSource[]): Promise<ScrapRow[]> {
    const costs = new Map<string, Prisma.Decimal>();
    const seesCosts = user.permissions.includes('service_reports.view');
    if (seesCosts) {
      const reports = await tx.serviceReport.findMany({
        where: {
          companyId: user.company.id,
          finishedAt: { not: null },
          ticket: { assetId: { in: rows.map(({ assetId }) => assetId) } },
        },
        select: { totalCost: true, ticket: { select: { assetId: true } } },
      });
      for (const { totalCost, ticket } of reports) {
        costs.set(ticket.assetId, totalCost.plus(costs.get(ticket.assetId) ?? 0));
      }
    }
    return rows.map((row) => ({
      id: row.id,
      scrapNo: row.scrapNo,
      status: row.status,
      asset: { id: row.asset.id, assetCode: row.asset.assetCode, name: row.asset.name },
      department: row.asset.department.name,
      reason: row.reason,
      note: row.note,
      purchasePrice: row.asset.purchasePrice?.toString() ?? null,
      repairCost: seesCosts ? (costs.get(row.assetId)?.toString() ?? '0') : null,
      requestedBy: row.requestedBy.name,
      createdAt: row.createdAt.toISOString(),
      decidedBy: row.decidedBy?.name ?? null,
      decidedAt: row.decidedAt?.toISOString() ?? null,
      decisionNote: row.decisionNote,
      salePrice: row.salePrice?.toString() ?? null,
      buyer: row.buyer,
      soldOn: row.soldOn && toDay(row.soldOn),
      actions: this.actionsFor(row, user),
    }));
  }

  private async scope(tx: Tx, user: SessionUser): Promise<Prisma.AssetScrapWhereInput> {
    return { companyId: user.company.id, asset: await assetScope(tx, user) };
  }
}
