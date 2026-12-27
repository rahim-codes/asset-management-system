import {
  REQUISITION_STATUSES,
  type FinishRequisitionInput,
  type IssueInput,
  type IssueOption,
  type RequestDecisionInput,
  type RequisitionAction,
  type RequisitionInput,
  type RequisitionList,
  type RequisitionQuery,
  type RequisitionRow,
  type RequisitionStatus,
  type SessionUser,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { dayInDhaka, toDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Asset, Prisma } from '../../generated/prisma/client.js';
import { AssetMovesService, FREE_IN_STOCK } from '../asset-control/asset-moves.service.js';
import { LoansService } from '../asset-control/loans.service.js';
import { departmentIdsOf } from '../assets/asset-scope.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { nextCode } from '../master/code-counter.js';
import { RequestAlertsService } from '../notifications/request-alerts.service.js';

const name = { select: { name: true } } as const;
const asset = { select: { assetCode: true, name: true } } as const;
const INCLUDE = {
  department: name,
  employee: name,
  requestedBy: name,
  decidedBy: name,
  items: {
    include: {
      category: { select: { id: true, name: true, nameBn: true } },
      transfers: { select: { transferNo: true, createdAt: true, asset } },
      loans: { select: { loanNo: true, givenAt: true, asset } },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.RequisitionInclude;
type Source = Prisma.RequisitionGetPayload<{ include: typeof INCLUDE }>;

const left = ({ quantity, transfers, loans }: Source['items'][number]) =>
  quantity - transfers.length - loans.length;

/** FR-35 and FR-36: ask for assets, get a yes, and take them from the stock. */
@Injectable()
export class RequisitionsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly moves: AssetMovesService,
    private readonly loans: LoansService,
    private readonly alerts: RequestAlertsService,
  ) {}

  list(user: SessionUser, query: RequisitionQuery): Promise<RequisitionList> {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    return this.db.forCompany(user.company.id, async (tx) => {
      const base: Prisma.RequisitionWhereInput = {
        AND: [
          await this.scope(tx, user),
          query.search
            ? {
                OR: [
                  { requisitionNo: contains },
                  { reason: contains },
                  { employee: { name: contains } },
                  { department: { name: contains } },
                  { items: { some: { category: { name: contains } } } },
                ],
              }
            : {},
        ],
      };
      const groups = await tx.requisition.groupBy({ by: ['status'], where: base, _count: true });
      const counts = Object.fromEntries(
        REQUISITION_STATUSES.map((status) => [
          status,
          groups.find((group) => group.status === status)?._count ?? 0,
        ]),
      ) as Record<RequisitionStatus, number>;
      const items = await tx.requisition.findMany({
        where: { AND: [base, { status: query.status }] },
        include: INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return {
        items: items.map((row) => this.toRow(row, user)),
        total: query.status
          ? counts[query.status]
          : Object.values(counts).reduce((sum, count) => sum + count, 0),
        counts,
      };
    });
  }

  find(user: SessionUser, requisitionNo: string): Promise<RequisitionRow> {
    return this.db.forCompany(user.company.id, async (tx) =>
      this.toRow(await this.findVisible(tx, user, { requisitionNo }), user),
    );
  }

  /** To decide, and to hand out. */
  async countWaiting(tx: Tx, user: SessionUser): Promise<number> {
    const waiting: Prisma.RequisitionWhereInput[] = [];
    if (user.permissions.includes('requisition.approve')) {
      waiting.push({ status: 'PENDING', requestedById: { not: user.id } });
    }
    if (user.permissions.includes('requisition.edit')) waiting.push({ status: 'APPROVED' });
    if (waiting.length === 0) return 0;
    return tx.requisition.count({ where: { AND: [await this.scope(tx, user), { OR: waiting }] } });
  }

  create(actor: Actor, input: RequisitionInput): Promise<{ requisitionNo: string }> {
    const { companyId, user } = actor;
    const { items, kind, reason, returnBy } = input;
    if (returnBy && returnBy < dayInDhaka()) {
      throw new AppException('VALIDATION_FAILED', { returnBy: 'in the past' });
    }
    return this.db.forCompany(companyId, async (tx) => {
      const place = await this.receiver(tx, user, input);
      const known = await tx.category.count({
        where: { companyId, isActive: true, id: { in: items.map((item) => item.categoryId) } },
      });
      if (known !== items.length) throw new AppException('VALIDATION_FAILED', { items: 'unknown' });
      const requisitionNo = await nextCode(tx, companyId, 'RQ');
      const { id } = await tx.requisition.create({
        data: {
          ...place,
          companyId,
          requisitionNo,
          kind,
          reason,
          returnBy: kind === 'LOAN' && returnBy ? new Date(returnBy) : null,
          requestedById: user.id,
        },
      });
      await tx.requisitionItem.createMany({
        data: items.map((item) => ({ ...item, companyId, requisitionId: id })),
      });
      await this.audit.recordChange(tx, actor, {
        action: 'CREATE',
        entity: 'requisition',
        entityId: id,
        after: { name: requisitionNo, reason },
      });
      const row = await this.findVisible(tx, user, { id });
      await this.alerts.ask(tx, actor, this.factsOf(row), [row.departmentId]);
      return { requisitionNo };
    });
  }

  decide(actor: Actor, id: string, { isApproved, note }: RequestDecisionInput): Promise<void> {
    return this.run(actor, id, 'DECIDE', () =>
      Promise.resolve({
        status: isApproved ? 'APPROVED' : 'REJECTED',
        decidedById: actor.user.id,
        decidedAt: new Date(),
        decisionNote: note,
      }),
    );
  }

  cancel(actor: Actor, id: string): Promise<void> {
    return this.run(actor, id, 'CANCEL', () => Promise.resolve({ status: 'CANCELLED' }));
  }

  /** The store has no more to give. */
  finish(actor: Actor, id: string, { note }: FinishRequisitionInput): Promise<void> {
    return this.run(actor, id, 'FINISH', () =>
      Promise.resolve({ status: 'DONE', finishNote: note }),
    );
  }

  /** Free assets of the kinds that are still missing. */
  options(user: SessionUser, id: string): Promise<IssueOption[]> {
    const companyId = user.company.id;
    return this.db.forCompany(companyId, async (tx) => {
      const row = await this.findVisible(tx, user, { id });
      const categoryIds = row.items.filter((item) => left(item) > 0).map((item) => item.categoryId);
      return tx.asset.findMany({
        where: { ...FREE_IN_STOCK, companyId, categoryId: { in: categoryIds } },
        select: { id: true, assetCode: true, name: true, model: true, categoryId: true },
        orderBy: { assetCode: 'asc' },
        take: 1000,
      });
    });
  }

  issue(actor: Actor, id: string, { items }: IssueInput): Promise<void> {
    return this.run(actor, id, 'ISSUE', async (tx, row) => {
      const missing = new Map(row.items.map((item) => [item.id, left(item)]));
      for (const [index, { itemId, assetId }] of items.entries()) {
        const item = row.items.find((line) => line.id === itemId);
        const free = await tx.asset.findFirst({
          where: { ...FREE_IN_STOCK, companyId: actor.companyId, id: assetId },
        });
        if (!item || !free || free.categoryId !== item.categoryId) {
          throw new AppException('VALIDATION_FAILED', { [`items.${index}.assetId`]: 'not free' });
        }
        const rest = missing.get(itemId)! - 1;
        if (rest < 0) throw new AppException('NOT_POSSIBLE_NOW');
        missing.set(itemId, rest);
        await this.handOut(tx, actor, row, itemId, free);
      }
      const isDone = [...missing.values()].every((count) => count === 0);
      return { status: isDone ? 'DONE' : 'APPROVED' };
    });
  }

  /** The request was approved, so the transfer needs no approval of its own. */
  private async handOut(tx: Tx, actor: Actor, row: Source, requisitionItemId: string, free: Asset) {
    const { companyId, user } = actor;
    const { departmentId, employeeId, returnBy } = row;
    if (row.kind === 'LOAN') {
      await this.loans.lend(tx, actor, free, {
        requisitionItemId,
        departmentId,
        employeeId,
        returnBy,
      });
      return;
    }
    const transferNo = await nextCode(tx, companyId, 'TR');
    const transfer = await tx.assetTransfer.create({
      data: {
        companyId,
        transferNo,
        status: 'DONE',
        requisitionItemId,
        assetId: free.id,
        fromDepartmentId: free.departmentId,
        fromLocationId: free.locationId,
        toBranchId: free.branchId,
        toDepartmentId: departmentId,
        toEmployeeId: employeeId,
        reason: `${row.requisitionNo}: ${row.reason}`.slice(0, 300),
        requestedById: row.requestedById,
        decidedById: row.decidedById,
        decidedAt: row.decidedAt,
        receivedAt: new Date(),
      },
    });
    await this.moves.move(tx, actor, free, {
      departmentId,
      employeeId,
      // The old place belongs to the old department.
      ...(departmentId !== free.departmentId && { locationId: null }),
      parentAssetId: null,
      status: 'ACTIVE',
    });
    await this.audit.recordChange(tx, actor, {
      action: 'CREATE',
      entity: 'transfer',
      entityId: transfer.id,
      after: { name: transferNo, assetCode: free.assetCode, issuedBy: user.name },
    });
  }

  private factsOf({ requisitionNo, items, department, reason, decisionNote }: Source) {
    const list = items.map(({ quantity, category }) => `${quantity} × ${category.name}`);
    return {
      kind: 'requisition' as const,
      no: requisitionNo,
      about: `${list.join(', ')}, ${department.name}`,
      reason: decisionNote ?? reason,
    };
  }

  /** Who only sees own things asks for the own desk. Others choose. */
  private async receiver(tx: Tx, user: SessionUser, input: RequisitionInput) {
    const companyId = user.company.id;
    const { dataScope } = user.role;
    if (dataScope === 'OWN') {
      const employee = await tx.employee.findFirst({
        where: { companyId, users: { some: { id: user.id } } },
      });
      if (!employee) throw new AppException('VALIDATION_FAILED', { departmentId: 'no employee' });
      return { departmentId: employee.departmentId, employeeId: employee.id };
    }
    const { departmentId, employeeId } = input;
    if (!departmentId) throw new AppException('VALIDATION_FAILED', { departmentId: 'required' });
    const isKnown = await tx.department.count({ where: { companyId, id: departmentId } });
    if (!isKnown) throw new AppException('VALIDATION_FAILED', { departmentId: 'unknown' });
    if (dataScope === 'DEPARTMENT' && !(await departmentIdsOf(tx, user)).includes(departmentId)) {
      throw new AppException('VALIDATION_FAILED', { departmentId: 'not yours' });
    }
    if (employeeId) {
      const works = await tx.employee.count({
        where: { companyId, id: employeeId, departmentId, isActive: true },
      });
      if (!works) throw new AppException('VALIDATION_FAILED', { employeeId: 'not in department' });
    }
    return { departmentId, employeeId };
  }

  private async run(
    actor: Actor,
    id: string,
    action: RequisitionAction,
    step: (tx: Tx, row: Source) => Promise<Prisma.RequisitionUncheckedUpdateManyInput>,
  ): Promise<void> {
    const { companyId, user } = actor;
    await this.db.forCompany(companyId, async (tx) => {
      await this.findVisible(tx, user, { id });
      // Two people in the store must not hand out the same line twice.
      await tx.$queryRaw`
        SELECT 1 FROM requisitions
        WHERE company_id = ${companyId}::uuid AND id = ${id}::uuid
        FOR UPDATE`;
      const row = await this.findVisible(tx, user, { id });
      if (!this.actionsFor(row, user).includes(action)) {
        const isOwn = action === 'DECIDE' && row.requestedById === user.id;
        if (isOwn && row.status === 'PENDING') throw new AppException('OWN_REQUEST');
        const needed = action === 'ISSUE' || action === 'FINISH' ? 'APPROVED' : 'PENDING';
        throw new AppException(row.status === needed ? 'FORBIDDEN' : 'NOT_POSSIBLE_NOW');
      }
      const data = await step(tx, row);
      await tx.requisition.update({ where: { companyId_id: { companyId, id } }, data });
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'requisition',
        entityId: id,
        before: { name: row.requisitionNo, status: row.status },
        after: {
          name: row.requisitionNo,
          status: data.status,
          note: data.decisionNote ?? data.finishNote,
        },
      });
      if (action === 'DECIDE') {
        const isApproved = data.status === 'APPROVED';
        const facts = this.factsOf({ ...row, decisionNote: data.decisionNote as string | null });
        await this.alerts.answer(tx, actor, facts, {
          requestedById: row.requestedById,
          isApproved,
        });
        if (isApproved)
          await this.alerts.toStore(tx, actor, facts, {
            requestedById: row.requestedById,
            departmentIds: [row.departmentId],
          });
      }
    });
  }

  private actionsFor(row: Source, { id, permissions }: SessionUser): RequisitionAction[] {
    const actions: RequisitionAction[] = [];
    if (row.status === 'PENDING') {
      const isMine = row.requestedById === id;
      if (!isMine && permissions.includes('requisition.approve')) actions.push('DECIDE');
      if (isMine) actions.push('CANCEL');
    }
    if (row.status === 'APPROVED' && permissions.includes('requisition.edit')) {
      actions.push('ISSUE', 'FINISH');
    }
    return actions;
  }

  private async findVisible(tx: Tx, user: SessionUser, where: Prisma.RequisitionWhereInput) {
    const row = await tx.requisition.findFirst({
      where: { AND: [await this.scope(tx, user), where] },
      include: INCLUDE,
    });
    if (!row) throw new AppException('NOT_FOUND');
    return row;
  }

  private toRow(row: Source, user: SessionUser): RequisitionRow {
    return {
      id: row.id,
      requisitionNo: row.requisitionNo,
      kind: row.kind,
      status: row.status,
      department: row.department.name,
      employee: row.employee?.name ?? null,
      reason: row.reason,
      returnBy: row.returnBy && toDay(row.returnBy),
      items: row.items.map(({ id, category, quantity, transfers, loans }) => ({
        id,
        category,
        quantity,
        issued: [
          ...transfers.map((item) => ({
            ...item.asset,
            paperNo: item.transferNo,
            issuedAt: item.createdAt.toISOString(),
          })),
          ...loans.map((item) => ({
            ...item.asset,
            paperNo: item.loanNo,
            issuedAt: item.givenAt.toISOString(),
          })),
        ],
      })),
      requestedBy: row.requestedBy.name,
      createdAt: row.createdAt.toISOString(),
      decidedBy: row.decidedBy?.name ?? null,
      decidedAt: row.decidedAt?.toISOString() ?? null,
      decisionNote: row.decisionNote,
      finishNote: row.finishNote,
      actions: this.actionsFor(row, user),
    };
  }

  private async scope(tx: Tx, user: SessionUser): Promise<Prisma.RequisitionWhereInput> {
    const companyId = user.company.id;
    const { dataScope } = user.role;
    if (dataScope === 'ALL') return { companyId };
    const own: Prisma.RequisitionWhereInput[] = [{ requestedById: user.id }];
    if (dataScope === 'DEPARTMENT') {
      own.push({ departmentId: { in: await departmentIdsOf(tx, user) } });
    }
    return { companyId, OR: own };
  }
}
