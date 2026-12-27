import type {
  LoanList,
  LoanQuery,
  LoanReturnInput,
  LoanRow,
  LoanStatus,
  SessionUser,
  StandbyInput,
  TicketAssetOption,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { dayInDhaka, toDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Asset, Prisma } from '../../generated/prisma/client.js';
import { assetScope } from '../assets/asset-scope.js';
import { AssetsService } from '../assets/assets.service.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { nextCode } from '../master/code-counter.js';
import { ticketScope } from '../tickets/ticket-scope.js';
import { AssetMovesService, FREE_IN_STOCK } from './asset-moves.service.js';

const ASSET = { select: { id: true, assetCode: true, name: true } } as const;
const name = { select: { name: true } } as const;
const LOAN_INCLUDE = {
  asset: ASSET,
  ticket: { select: { ticketNo: true, status: true, asset: ASSET } },
  department: name,
  employee: name,
  givenBy: name,
} satisfies Prisma.AssetLoanInclude;
type LoanSource = Prisma.AssetLoanGetPayload<{ include: typeof LOAN_INCLUDE }>;

type LoanKind = NonNullable<LoanQuery['kind']>;
const OF_KIND: Record<LoanKind, Prisma.AssetLoanWhereInput> = {
  STANDBY: { ticketId: { not: null } },
  REQUEST: { ticketId: null },
};

const today = () => new Date(dayInDhaka());

const statusOf = ({ returnedAt, returnBy, ticket }: LoanSource): LoanStatus => {
  if (returnedAt) return 'RETURNED';
  return ticket?.status === 'CLOSED' || (returnBy && returnBy < today()) ? 'DUE' : 'OUT';
};

const filterOf = (status: LoanStatus | undefined): Prisma.AssetLoanWhereInput => {
  switch (status) {
    case 'RETURNED':
      return { returnedAt: { not: null } };
    case 'OUT':
      return { returnedAt: null };
    case 'DUE':
      return {
        returnedAt: null,
        OR: [{ ticket: { status: 'CLOSED' } }, { returnBy: { lt: today() } }],
      };
    default:
      return {};
  }
};

const toRow = (loan: LoanSource): LoanRow => ({
  id: loan.id,
  loanNo: loan.loanNo,
  status: statusOf(loan),
  asset: loan.asset,
  insteadOf: loan.ticket?.asset ?? null,
  ticketNo: loan.ticket?.ticketNo ?? null,
  isRepaired: loan.ticket?.status === 'CLOSED',
  department: loan.department.name,
  employee: loan.employee?.name ?? null,
  givenBy: loan.givenBy.name,
  givenAt: loan.givenAt.toISOString(),
  returnBy: loan.returnBy && toDay(loan.returnBy),
  returnedAt: loan.returnedAt?.toISOString() ?? null,
});

/** FR-31 and FR-36: something to work with during a repair, or for some days. */
@Injectable()
export class LoansService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly assets: AssetsService,
    private readonly moves: AssetMovesService,
  ) {}

  list(user: SessionUser, query: LoanQuery): Promise<LoanList> {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    return this.db.forCompany(user.company.id, async (tx) => {
      const base: Prisma.AssetLoanWhereInput = {
        AND: [
          await this.scope(tx, user),
          { ticketId: query.ticketId },
          query.kind ? OF_KIND[query.kind] : {},
          query.search
            ? {
                OR: [
                  { loanNo: contains },
                  { asset: { name: contains } },
                  { asset: { assetCode: contains } },
                  { ticket: { ticketNo: contains } },
                  { employee: { name: contains } },
                ],
              }
            : {},
        ],
      };
      const count = (status?: LoanStatus) =>
        tx.assetLoan.count({ where: { AND: [base, filterOf(status)] } });
      const items = await tx.assetLoan.findMany({
        where: { AND: [base, filterOf(query.status)] },
        include: LOAN_INCLUDE,
        orderBy: [{ givenAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return {
        items: items.map(toRow),
        total: await count(query.status),
        counts: {
          OUT: await count('OUT'),
          DUE: await count('DUE'),
          RETURNED: await count('RETURNED'),
        },
      };
    });
  }

  async countDue(tx: Tx, user: SessionUser, kind: LoanKind): Promise<number> {
    return tx.assetLoan.count({
      where: { AND: [await this.scope(tx, user), filterOf('DUE'), OF_KIND[kind]] },
    });
  }

  async findOpenOf(tx: Tx, companyId: string, employeeId: string): Promise<LoanRow[]> {
    const loans = await tx.assetLoan.findMany({
      where: { companyId, employeeId, returnedAt: null },
      include: LOAN_INCLUDE,
      orderBy: { givenAt: 'asc' },
    });
    return loans.map(toRow);
  }

  /** What is free in the stock. The same kind of asset as the broken one comes first. */
  candidates(user: SessionUser, ticketId: string, search: string): Promise<TicketAssetOption[]> {
    const contains = { contains: search, mode: 'insensitive' } as const;
    const companyId = user.company.id;
    return this.db.forCompany(companyId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { AND: [await ticketScope(tx, user), { id: ticketId }] },
        select: { assetId: true, asset: { select: { categoryId: true } } },
      });
      if (!ticket) throw new AppException('NOT_FOUND');
      const rows = await tx.asset.findMany({
        where: {
          AND: [
            await assetScope(tx, user),
            { OR: [{ name: contains }, { assetCode: contains }] },
            {
              ...FREE_IN_STOCK,
              id: { not: ticket.assetId },
            },
          ],
        },
        select: { ...ASSET.select, categoryId: true },
        orderBy: { assetCode: 'asc' },
        take: 200,
      });
      const isSameKind = (row: { categoryId: string }) =>
        Number(row.categoryId === ticket.asset.categoryId);
      return rows
        .sort((a, b) => isSameKind(b) - isSameKind(a))
        .slice(0, 20)
        .map(({ id, assetCode, name: label }) => ({ id, assetCode, name: label }));
    });
  }

  give(actor: Actor, { ticketId, assetId, returnBy }: StandbyInput): Promise<{ loanNo: string }> {
    const { companyId, user } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { AND: [await ticketScope(tx, user), { id: ticketId }] },
        include: { asset: true },
      });
      if (!ticket) throw new AppException('VALIDATION_FAILED', { ticketId: 'unknown' });
      if (ticket.status === 'CLOSED') throw new AppException('NOT_POSSIBLE_NOW');
      if (returnBy && returnBy < dayInDhaka()) {
        throw new AppException('VALIDATION_FAILED', { returnBy: 'in the past' });
      }
      const asset = await this.assets.findVisible(tx, user, assetId);
      if (asset.status !== 'IN_STOCK' || asset.id === ticket.assetId) {
        throw new AppException('VALIDATION_FAILED', { assetId: 'not in stock' });
      }
      await this.moves.assertFree(tx, asset);
      // The user of the broken one has it now.
      const loanNo = await this.lend(tx, actor, asset, {
        ticketId,
        departmentId: ticket.departmentId,
        employeeId: ticket.asset.employeeId,
        returnBy: returnBy ? new Date(returnBy) : null,
      });
      return { loanNo };
    });
  }

  /** Gives a free asset to somebody for a while. It still belongs to its own department. */
  async lend(
    tx: Tx,
    actor: Actor,
    asset: Asset,
    to: {
      departmentId: string;
      employeeId: string | null;
      returnBy: Date | null;
      ticketId?: string;
      requisitionItemId?: string;
    },
  ): Promise<string> {
    const { companyId, user } = actor;
    const loanNo = await nextCode(tx, companyId, to.ticketId ? 'SB' : 'LN');
    const loan = await tx.assetLoan.create({
      data: { ...to, companyId, loanNo, assetId: asset.id, givenById: user.id },
    });
    await this.moves.move(tx, actor, asset, { employeeId: to.employeeId, status: 'ACTIVE' });
    await this.audit.recordChange(tx, actor, {
      action: 'CREATE',
      entity: 'loan',
      entityId: loan.id,
      after: { name: loanNo, assetCode: asset.assetCode },
    });
    return loanNo;
  }

  takeBack(actor: Actor, id: string, { isDamaged }: LoanReturnInput): Promise<void> {
    const { companyId, user } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const loan = await tx.assetLoan.findFirst({
        where: { AND: [await this.scope(tx, user), { id }] },
      });
      if (!loan) throw new AppException('NOT_FOUND');
      const { count } = await tx.assetLoan.updateMany({
        where: { companyId, id, returnedAt: null },
        data: { returnedAt: new Date(), receivedById: user.id },
      });
      if (count === 0) throw new AppException('NOT_POSSIBLE_NOW');

      const asset = await this.moves.findAsset(tx, companyId, loan.assetId);
      if (asset.status === 'UNDER_REPAIR') {
        // It broke too. When its own ticket closes it goes back to stock.
        await tx.ticket.updateMany({
          where: { companyId, assetId: asset.id, status: { not: 'CLOSED' } },
          data: { assetStatus: 'IN_STOCK' },
        });
        await this.moves.move(tx, actor, asset, { employeeId: null });
      } else {
        await this.moves.move(tx, actor, asset, {
          employeeId: null,
          status: isDamaged ? 'DAMAGED' : 'IN_STOCK',
        });
      }
      const label = { name: loan.loanNo, assetCode: asset.assetCode };
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'loan',
        entityId: id,
        before: label,
        after: { ...label, returnedAt: new Date(), isDamaged },
      });
    });
  }

  /** Through the asset, or through the ticket it helps with. */
  private async scope(tx: Tx, user: SessionUser): Promise<Prisma.AssetLoanWhereInput> {
    const companyId = user.company.id;
    if (user.role.dataScope === 'ALL') return { companyId };
    return {
      companyId,
      OR: [{ asset: await assetScope(tx, user) }, { ticket: await ticketScope(tx, user) }],
    };
  }
}
