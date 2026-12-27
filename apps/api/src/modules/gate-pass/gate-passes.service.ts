import type {
  GatePassInput,
  GatePassList,
  GatePassQuery,
  GatePassReturnInput,
  GatePassRow,
  GatePassStatus,
  SendToVendorInput,
  SessionUser,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { dayInDhaka, toDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import { Prisma, type GatePass } from '../../generated/prisma/client.js';
import { assetScope } from '../assets/asset-scope.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { nextCode } from '../master/code-counter.js';
import { needsApproval, pauseClock, resumeClock } from '../tickets/ticket-rules.js';
import { TicketWorkflowService } from '../tickets/ticket-workflow.service.js';

export const GATE_PASS_INCLUDE = {
  asset: { select: { assetCode: true, name: true, model: true, serialNo: true } },
  supplier: { select: { name: true } },
  createdBy: { select: { name: true } },
  vendorRepair: { include: { ticket: { select: { ticketNo: true } } } },
} satisfies Prisma.GatePassInclude;
type GatePassSource = Prisma.GatePassGetPayload<{ include: typeof GATE_PASS_INCLUDE }>;

/** DATE columns compare with a day at midnight UTC. */
const today = () => new Date(dayInDhaka());

const statusOf = ({ returnedAt, returnBy }: GatePass): GatePassStatus => {
  if (returnedAt) return 'RETURNED';
  return returnBy < today() ? 'LATE' : 'OUTSIDE';
};

export const toGatePassRow = (pass: GatePassSource): GatePassRow => ({
  id: pass.id,
  gatePassNo: pass.gatePassNo,
  status: statusOf(pass),
  asset: pass.asset,
  itemNote: pass.itemNote,
  supplier: pass.supplier.name,
  reason: pass.reason,
  ticketNo: pass.vendorRepair?.ticket.ticketNo ?? null,
  carriedBy: pass.carriedBy,
  createdBy: pass.createdBy.name,
  returnBy: toDay(pass.returnBy),
  outAt: pass.outAt.toISOString(),
  returnedAt: pass.returnedAt?.toISOString() ?? null,
  isRepair: pass.vendorRepair !== null,
  quotedCost: pass.vendorRepair?.quotedCost?.toString() ?? null,
});

const filterOf = (status: GatePassStatus | undefined): Prisma.GatePassWhereInput => {
  switch (status) {
    case 'RETURNED':
      return { returnedAt: { not: null } };
    case 'OUTSIDE':
      return { returnedAt: null };
    case 'LATE':
      return { returnedAt: null, returnBy: { lt: today() } };
    default:
      return {};
  }
};

/** FR-21: no asset leaves without a paper, and somebody asks for it when it does not come back. */
@Injectable()
export class GatePassesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly workflow: TicketWorkflowService,
  ) {}

  list(user: SessionUser, query: GatePassQuery): Promise<GatePassList> {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    return this.db.forCompany(user.company.id, async (tx) => {
      const base: Prisma.GatePassWhereInput = {
        AND: [
          await this.scope(tx, user),
          query.search
            ? {
                OR: [
                  { gatePassNo: contains },
                  { asset: { name: contains } },
                  { asset: { assetCode: contains } },
                  { supplier: { name: contains } },
                ],
              }
            : {},
        ],
      };
      const count = (status?: GatePassStatus) =>
        tx.gatePass.count({ where: { AND: [base, filterOf(status)] } });
      const where = { AND: [base, filterOf(query.status)] };
      const items = await tx.gatePass.findMany({
        where,
        include: GATE_PASS_INCLUDE,
        orderBy: [{ outAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return {
        items: items.map(toGatePassRow),
        total: await count(query.status),
        counts: {
          OUTSIDE: await count('OUTSIDE'),
          LATE: await count('LATE'),
          RETURNED: await count('RETURNED'),
        },
      };
    });
  }

  find(user: SessionUser, gatePassNo: string): Promise<GatePassRow> {
    return this.db.forCompany(user.company.id, async (tx) => {
      const pass = await tx.gatePass.findFirst({
        where: { AND: [await this.scope(tx, user), { gatePassNo }] },
        include: GATE_PASS_INCLUDE,
      });
      if (!pass) throw new AppException('NOT_FOUND');
      return toGatePassRow(pass);
    });
  }

  async countLate(tx: Tx, user: SessionUser): Promise<number> {
    return tx.gatePass.count({ where: { AND: [await this.scope(tx, user), filterOf('LATE')] } });
  }

  /** An asset that leaves for something else than a repair. */
  create(actor: Actor, input: GatePassInput): Promise<{ gatePassNo: string }> {
    return this.db.forCompany(actor.companyId, async (tx) => {
      const asset = await tx.asset.findFirst({
        where: { AND: [await assetScope(tx, actor.user), { id: input.assetId }] },
      });
      if (!asset) throw new AppException('VALIDATION_FAILED', { assetId: 'unknown' });
      if (asset.status === 'SCRAPPED') throw new AppException('ASSET_IS_SCRAPPED');
      await this.findSupplier(tx, actor.companyId, input.supplierId);
      const { gatePassNo } = await this.issue(tx, actor, input);
      return { gatePassNo };
    });
  }

  /** FR-22: the asset of a ticket goes to a vendor. Makes the gate pass at the same time. */
  async sendToVendor(
    actor: Actor,
    { ticketId, quotedCost, ...pass }: SendToVendorInput,
  ): Promise<{ gatePassNo: string }> {
    const { companyId, user } = actor;
    let gatePassNo = '';
    await this.workflow.run(actor, ticketId, 'SEND_TO_VENDOR', async (step) => {
      const { tx, ticket, settings, now } = step;
      const report = ticket.report!;
      const vendor = await this.findSupplier(tx, companyId, pass.supplierId);
      if (!vendor.isVendor) {
        throw new AppException('VALIDATION_FAILED', { supplierId: 'does no repairs' });
      }
      const problem = await tx.problemType.findUniqueOrThrow({
        where: { companyId_id: { companyId, id: ticket.problemTypeId } },
      });

      const vendorCost = report.vendorCost.plus(quotedCost ?? 0);
      const totalCost = report.totalCost.plus(quotedCost ?? 0);
      if (needsApproval({ ...ticket, report: { ...report, totalCost } }, settings)) {
        // Who may approve does so by sending it, for the technician. Nobody else can send it.
        const mayApprove =
          user.permissions.includes('service_reports.approve') && report.technicianId !== user.id;
        if (!mayApprove) throw new AppException('COST_NEEDS_APPROVAL');
        await tx.approval.create({
          data: {
            companyId,
            ticketId,
            amount: totalCost,
            status: 'APPROVED',
            note: vendor.name,
            requestedById: report.technicianId,
            decidedById: user.id,
            decidedAt: now,
          },
        });
      }

      const created = await this.issue(tx, actor, {
        ...pass,
        assetId: ticket.assetId,
        reason: problem.name,
      });
      gatePassNo = created.gatePassNo;
      await tx.vendorRepair.create({
        data: { companyId, ticketId, gatePassId: created.id, vendorId: vendor.id, quotedCost },
      });
      await tx.serviceReport.update({
        where: { companyId_id: { companyId, id: report.id } },
        data: { vendorCost, totalCost },
      });
      return {
        event: 'AT_VENDOR',
        note: `${vendor.name}, ${gatePassNo}`,
        details: { until: pass.returnBy, amount: quotedCost ?? undefined },
        data: {
          status: 'AT_VENDOR',
          waitingNote: vendor.name,
          waitingUntil: new Date(pass.returnBy),
          ...pauseClock(now),
        },
      };
    });
    return { gatePassNo };
  }

  async takeBack(actor: Actor, id: string, { cost }: GatePassReturnInput): Promise<void> {
    const { companyId } = actor;
    const repair = await this.db.forCompany(companyId, async (tx) => {
      const pass = await tx.gatePass.findFirst({
        where: { AND: [await this.scope(tx, actor.user), { id }] },
        include: { vendorRepair: true },
      });
      if (!pass) throw new AppException('NOT_FOUND');
      if (!pass.vendorRepair) await this.close(tx, actor, pass, new Date());
      return pass.vendorRepair && { ...pass.vendorRepair, gatePass: pass };
    });
    if (!repair) return;

    if (cost === null) throw new AppException('VALIDATION_FAILED', { cost: 'needed for a repair' });
    await this.workflow.run(actor, repair.ticketId, 'RETURN_FROM_VENDOR', async (step) => {
      const { tx, ticket, now } = step;
      const report = ticket.report!;
      await this.close(tx, actor, repair.gatePass, now);
      await tx.vendorRepair.update({
        where: { id: repair.id, companyId },
        data: { cost },
      });
      // The real cost takes the place of the quote.
      const difference = new Prisma.Decimal(cost).minus(repair.quotedCost ?? 0);
      await tx.serviceReport.update({
        where: { companyId_id: { companyId, id: report.id } },
        data: {
          vendorCost: report.vendorCost.plus(difference),
          totalCost: report.totalCost.plus(difference),
        },
      });
      return {
        event: 'RESUMED',
        note: `${ticket.waitingNote ?? ''}, ${repair.gatePass.gatePassNo}`.replace(/^, /, ''),
        details: { amount: cost },
        data: { status: 'IN_PROGRESS', ...resumeClock(ticket, now) },
      };
    });
  }

  private async issue(
    tx: Tx,
    actor: Actor,
    { returnBy, ...input }: GatePassInput,
  ): Promise<GatePass> {
    const { companyId, user } = actor;
    if (returnBy < dayInDhaka()) {
      throw new AppException('VALIDATION_FAILED', { returnBy: 'in the past' });
    }
    const outside = await tx.gatePass.count({
      where: { companyId, assetId: input.assetId, returnedAt: null },
    });
    if (outside > 0) throw new AppException('ASSET_IS_OUTSIDE');
    const pass = await tx.gatePass.create({
      data: {
        ...input,
        companyId,
        gatePassNo: await nextCode(tx, companyId, 'GP'),
        returnBy: new Date(returnBy),
        createdById: user.id,
      },
    });
    await this.audit.recordChange(tx, actor, {
      action: 'CREATE',
      entity: 'gate-pass',
      entityId: pass.id,
      after: {
        name: pass.gatePassNo,
        supplierId: pass.supplierId,
        reason: pass.reason,
        carriedBy: pass.carriedBy,
        returnBy,
      },
    });
    return pass;
  }

  private async close(tx: Tx, actor: Actor, { id, gatePassNo }: GatePass, now: Date) {
    const { count } = await tx.gatePass.updateMany({
      where: { companyId: actor.companyId, id, returnedAt: null },
      data: { returnedAt: now },
    });
    if (count === 0) throw new AppException('NOT_POSSIBLE_NOW');
    await this.audit.recordChange(tx, actor, {
      action: 'UPDATE',
      entity: 'gate-pass',
      entityId: id,
      before: { name: gatePassNo },
      after: { name: gatePassNo, returnedAt: now },
    });
  }

  private async scope(tx: Tx, user: SessionUser): Promise<Prisma.GatePassWhereInput> {
    return { companyId: user.company.id, asset: await assetScope(tx, user) };
  }

  private async findSupplier(tx: Tx, companyId: string, id: string) {
    const supplier = await tx.supplier.findFirst({ where: { companyId, id, isActive: true } });
    if (!supplier) throw new AppException('VALIDATION_FAILED', { supplierId: 'unknown' });
    return supplier;
  }
}
