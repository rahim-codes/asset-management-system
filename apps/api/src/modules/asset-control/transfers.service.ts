import type {
  RequestDecisionInput,
  SessionUser,
  TransferAction,
  TransferInput,
  TransferList,
  TransferQuery,
  TransferRow,
  TransferStatus,
} from '@ams/shared';
import { TRANSFER_STATUSES } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { AssetStatus, Prisma } from '../../generated/prisma/client.js';
import { assetScope, departmentIdsOf } from '../assets/asset-scope.js';
import { AssetsService } from '../assets/assets.service.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { nextCode } from '../master/code-counter.js';
import { RequestAlertsService } from '../notifications/request-alerts.service.js';
import { AssetMovesService } from './asset-moves.service.js';

const name = { select: { name: true } } as const;
export const TRANSFER_INCLUDE = {
  asset: { select: { id: true, assetCode: true, name: true, model: true, serialNo: true } },
  fromDepartment: name,
  fromLocation: name,
  fromEmployee: name,
  toDepartment: name,
  toLocation: name,
  toEmployee: name,
  requestedBy: name,
  decidedBy: name,
  receivedBy: name,
} satisfies Prisma.AssetTransferInclude;
type TransferSource = Prisma.AssetTransferGetPayload<{ include: typeof TRANSFER_INCLUDE }>;

const POSSIBLE_IN: Record<TransferAction, TransferStatus[]> = {
  DECIDE: ['PENDING'],
  RECEIVE: ['APPROVED'],
  CANCEL: ['PENDING', 'APPROVED'],
};

const factsOf = ({ transferNo, asset, fromDepartment, toDepartment, reason }: TransferSource) => ({
  kind: 'transfer' as const,
  no: transferNo,
  about: `${asset.name} (${asset.assetCode}), ${fromDepartment.name} → ${toDepartment.name}`,
  reason,
});

/** What decides who may do what. Loaded once for a whole list. */
interface Viewer {
  user: SessionUser;
  employeeId: string | null;
  /** Null: all of them. */
  departmentIds: string[] | null;
}

/** FR-25: ask, approve, and confirm that it has arrived. The asset moves only at the end. */
@Injectable()
export class TransfersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly assets: AssetsService,
    private readonly moves: AssetMovesService,
    private readonly alerts: RequestAlertsService,
  ) {}

  list(user: SessionUser, query: TransferQuery): Promise<TransferList> {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    return this.db.forCompany(user.company.id, async (tx) => {
      const viewer = await this.viewerOf(tx, user);
      const base: Prisma.AssetTransferWhereInput = {
        AND: [
          await this.scope(tx, viewer),
          query.search
            ? {
                OR: [
                  { transferNo: contains },
                  { asset: { name: contains } },
                  { asset: { assetCode: contains } },
                  { fromEmployee: { name: contains } },
                  { toEmployee: { name: contains } },
                ],
              }
            : {},
        ],
      };
      const grouped = await tx.assetTransfer.groupBy({ by: ['status'], where: base, _count: true });
      const counts = Object.fromEntries(
        TRANSFER_STATUSES.map((status) => [
          status,
          grouped.find((row) => row.status === status)?._count ?? 0,
        ]),
      ) as Record<TransferStatus, number>;
      const items = await tx.assetTransfer.findMany({
        where: { AND: [base, query.status ? { status: query.status } : {}] },
        include: TRANSFER_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return {
        items: items.map((row) => this.toRow(row, viewer)),
        total: query.status
          ? counts[query.status]
          : Object.values(counts).reduce((sum, count) => sum + count, 0),
        counts,
      };
    });
  }

  find(user: SessionUser, transferNo: string): Promise<TransferRow> {
    return this.db.forCompany(user.company.id, async (tx) => {
      const viewer = await this.viewerOf(tx, user);
      const row = await tx.assetTransfer.findFirst({
        where: { AND: [await this.scope(tx, viewer), { transferNo }] },
        include: TRANSFER_INCLUDE,
      });
      if (!row) throw new AppException('NOT_FOUND');
      return this.toRow(row, viewer);
    });
  }

  /** What waits for this user. Every employee can confirm what was handed over to them. */
  waiting(user: SessionUser): Promise<TransferRow[]> {
    return this.db.forCompany(user.company.id, (tx) => this.findWaiting(tx, user));
  }

  async countWaiting(tx: Tx, user: SessionUser): Promise<number> {
    return (await this.findWaiting(tx, user)).length;
  }

  create(actor: Actor, input: TransferInput): Promise<{ transferNo: string }> {
    const { companyId, user } = actor;
    const { toBranchId, toDepartmentId, toLocationId, toEmployeeId, toStock } = input;
    return this.db.forCompany(companyId, async (tx) => {
      const asset = await this.assets.findVisible(tx, user, input.assetId);
      await this.moves.assertFree(tx, asset);
      await this.assertPlace(tx, companyId, input);
      const isSame =
        asset.departmentId === toDepartmentId &&
        asset.branchId === toBranchId &&
        asset.locationId === toLocationId &&
        asset.employeeId === toEmployeeId &&
        (asset.status === 'IN_STOCK') === toStock;
      if (isSame) throw new AppException('VALIDATION_FAILED', { toDepartmentId: 'no change' });

      const transfer = await tx.assetTransfer.create({
        data: {
          ...input,
          companyId,
          transferNo: await nextCode(tx, companyId, 'TR'),
          fromDepartmentId: asset.departmentId,
          fromLocationId: asset.locationId,
          fromEmployeeId: asset.employeeId,
          requestedById: user.id,
        },
      });
      await this.audit.recordChange(tx, actor, {
        action: 'CREATE',
        entity: 'transfer',
        entityId: transfer.id,
        after: {
          name: transfer.transferNo,
          assetCode: asset.assetCode,
          departmentId: toDepartmentId,
          employeeId: toEmployeeId,
          reason: input.reason,
        },
      });
      const row = await tx.assetTransfer.findUniqueOrThrow({
        where: { companyId_id: { companyId, id: transfer.id } },
        include: TRANSFER_INCLUDE,
      });
      await this.alerts.ask(tx, actor, factsOf(row), [asset.departmentId, toDepartmentId]);
      return { transferNo: transfer.transferNo };
    });
  }

  decide(actor: Actor, id: string, { isApproved, note }: RequestDecisionInput): Promise<void> {
    return this.run(actor, id, 'DECIDE', async (tx, transfer) => {
      if (isApproved) {
        const asset = await this.moves.findAsset(tx, actor.companyId, transfer.assetId);
        await this.moves.assertFree(tx, asset, id);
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

  receive(actor: Actor, id: string): Promise<void> {
    return this.run(actor, id, 'RECEIVE', async (tx, transfer) => {
      const asset = await this.moves.findAsset(tx, actor.companyId, transfer.assetId);
      await this.moves.assertFree(tx, asset, id);
      await this.moves.move(tx, actor, asset, {
        branchId: transfer.toBranchId,
        departmentId: transfer.toDepartmentId,
        locationId: transfer.toLocationId,
        employeeId: transfer.toEmployeeId,
        status: this.statusAfter(asset.status, transfer.toStock),
      });
      return { status: 'DONE', receivedById: actor.user.id, receivedAt: new Date() };
    });
  }

  /** A damaged machine is still damaged in its new place. */
  private statusAfter(status: AssetStatus, toStock: boolean): AssetStatus {
    if (status === 'DAMAGED') return status;
    return toStock ? 'IN_STOCK' : 'ACTIVE';
  }

  private async run(
    actor: Actor,
    id: string,
    action: TransferAction,
    step: (tx: Tx, row: TransferSource) => Promise<Prisma.AssetTransferUncheckedUpdateManyInput>,
  ): Promise<void> {
    const { companyId, user } = actor;
    await this.db.forCompany(companyId, async (tx) => {
      const viewer = await this.viewerOf(tx, user);
      const row = await tx.assetTransfer.findFirst({
        where: { AND: [await this.scope(tx, viewer), { id }] },
        include: TRANSFER_INCLUDE,
      });
      if (!row) throw new AppException('NOT_FOUND');
      if (!this.actionsFor(row, viewer).includes(action)) {
        const isOwn = action === 'DECIDE' && row.requestedById === user.id;
        if (isOwn && row.status === 'PENDING') throw new AppException('OWN_REQUEST');
        throw new AppException(
          !POSSIBLE_IN[action].includes(row.status) ? 'NOT_POSSIBLE_NOW' : 'FORBIDDEN',
        );
      }
      const data = await step(tx, row);
      // Only when nobody else was faster.
      const { count } = await tx.assetTransfer.updateMany({
        where: { companyId, id, status: row.status },
        data,
      });
      if (count === 0) throw new AppException('NOT_POSSIBLE_NOW');
      const label = { name: row.transferNo, assetCode: row.asset.assetCode };
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'transfer',
        entityId: id,
        before: { ...label, status: row.status },
        after: { ...label, status: data.status, note: data.decisionNote },
      });
      if (action === 'DECIDE') {
        const reason = (data.decisionNote as string | null) ?? row.reason;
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

  private async findWaiting(tx: Tx, user: SessionUser): Promise<TransferRow[]> {
    const viewer = await this.viewerOf(tx, user);
    const rows = await tx.assetTransfer.findMany({
      where: {
        AND: [await this.scope(tx, viewer), { status: { in: ['PENDING', 'APPROVED'] } }],
      },
      include: TRANSFER_INCLUDE,
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    return rows
      .map((row) => this.toRow(row, viewer))
      .filter(({ actions }) => actions.includes('DECIDE') || actions.includes('RECEIVE'));
  }

  private actionsFor(row: TransferSource, viewer: Viewer): TransferAction[] {
    const { user, employeeId, departmentIds } = viewer;
    const has = (action: 'edit' | 'approve') => user.permissions.includes(`transfer.${action}`);
    const ownsDepartment = (id: string) => departmentIds === null || departmentIds.includes(id);
    const isMine = row.requestedById === user.id;
    const actions: TransferAction[] = [];
    if (row.status === 'PENDING' && has('approve') && !isMine) {
      // The head of either department can say yes.
      if (ownsDepartment(row.fromDepartmentId) || ownsDepartment(row.toDepartmentId)) {
        actions.push('DECIDE');
      }
    }
    if (row.status === 'APPROVED') {
      const isReceiver = row.toEmployeeId !== null && row.toEmployeeId === employeeId;
      const isHead = has('approve') && ownsDepartment(row.toDepartmentId);
      if (isReceiver || isHead || (has('edit') && departmentIds === null)) actions.push('RECEIVE');
    }
    const isOpen = row.status === 'PENDING' || row.status === 'APPROVED';
    if (isOpen && (isMine || (has('edit') && departmentIds === null))) actions.push('CANCEL');
    return actions;
  }

  private toRow(row: TransferSource, viewer: Viewer): TransferRow {
    return {
      id: row.id,
      transferNo: row.transferNo,
      kind: row.kind,
      status: row.status,
      asset: row.asset,
      from: {
        department: row.fromDepartment.name,
        location: row.fromLocation?.name ?? null,
        employee: row.fromEmployee?.name ?? null,
      },
      to: {
        department: row.toDepartment.name,
        location: row.toLocation?.name ?? null,
        employee: row.toEmployee?.name ?? null,
        isStock: row.toStock,
      },
      reason: row.reason,
      requestedBy: row.requestedBy.name,
      createdAt: row.createdAt.toISOString(),
      decidedBy: row.decidedBy?.name ?? null,
      decidedAt: row.decidedAt?.toISOString() ?? null,
      decisionNote: row.decisionNote,
      receivedBy: row.receivedBy?.name ?? null,
      receivedAt: row.receivedAt?.toISOString() ?? null,
      actions: this.actionsFor(row, viewer),
    };
  }

  private async viewerOf(tx: Tx, user: SessionUser): Promise<Viewer> {
    const { employeeId } = await tx.user.findUniqueOrThrow({
      where: { companyId_id: { companyId: user.company.id, id: user.id } },
      select: { employeeId: true },
    });
    const { dataScope } = user.role;
    const departmentIds =
      dataScope === 'ALL' ? null : dataScope === 'OWN' ? [] : await departmentIdsOf(tx, user);
    return { user, employeeId, departmentIds };
  }

  private async scope(
    tx: Tx,
    { user, employeeId, departmentIds }: Viewer,
  ): Promise<Prisma.AssetTransferWhereInput> {
    const companyId = user.company.id;
    const mine: Prisma.AssetTransferWhereInput[] = [
      { requestedById: user.id },
      ...(employeeId ? [{ toEmployeeId: employeeId }] : []),
    ];
    // Without the permission only what is handed over to this person.
    if (!user.permissions.includes('transfer.view')) return { companyId, OR: mine };
    if (departmentIds === null) return { companyId };
    return {
      companyId,
      OR: [
        ...mine,
        { asset: await assetScope(tx, user) },
        { fromDepartmentId: { in: departmentIds } },
        { toDepartmentId: { in: departmentIds } },
      ],
    };
  }

  private async assertPlace(tx: Tx, companyId: string, input: TransferInput): Promise<void> {
    const { toBranchId, toDepartmentId, toLocationId, toEmployeeId } = input;
    const isActive = true;
    const problems: Record<string, string> = {};
    if (!(await tx.branch.count({ where: { companyId, id: toBranchId, isActive } }))) {
      problems.toBranchId = 'unknown';
    }
    if (!(await tx.department.count({ where: { companyId, id: toDepartmentId, isActive } }))) {
      problems.toDepartmentId = 'unknown';
    }
    if (
      toLocationId &&
      !(await tx.location.count({
        where: { companyId, id: toLocationId, branchId: toBranchId, isActive },
      }))
    ) {
      problems.toLocationId = 'not in this branch';
    }
    if (
      toEmployeeId &&
      !(await tx.employee.count({
        where: { companyId, id: toEmployeeId, departmentId: toDepartmentId, isActive },
      }))
    ) {
      problems.toEmployeeId = 'not in this department';
    }
    if (Object.keys(problems).length > 0) throw new AppException('VALIDATION_FAILED', problems);
  }
}
