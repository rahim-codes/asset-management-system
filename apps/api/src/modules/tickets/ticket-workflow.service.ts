import type {
  AssignTicketInput,
  CompanySettings,
  DecisionInput,
  TicketAction,
  TicketEvent,
  TicketLogDetails,
  WaitTicketInput,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { AssetStatus, Prisma } from '../../generated/prisma/client.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { nextCode } from '../master/code-counter.js';
import { StockService } from '../stock/stock.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  actionsFor,
  addHours,
  hoursFor,
  lateMinutes,
  pauseClock,
  resumeClock,
  TICKET_STATE,
  type TicketState,
} from './ticket-rules.js';
import { TicketAlertsService } from './ticket-alerts.service.js';
import { ticketScope } from './ticket-scope.js';
import { TicketsService } from './tickets.service.js';

interface Step {
  tx: Tx;
  ticket: TicketState;
  settings: CompanySettings;
  now: Date;
}

/** What a step does to the ticket and what the history says about it. */
interface StepResult {
  data: Prisma.TicketUncheckedUpdateInput;
  event: TicketEvent;
  note?: string | null;
  details?: TicketLogDetails;
}

/** Moves a ticket from one status to the next. */
@Injectable()
export class TicketWorkflowService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly tickets: TicketsService,
    private readonly stock: StockService,
    private readonly alerts: TicketAlertsService,
  ) {}

  assign(actor: Actor, id: string, input: AssignTicketInput): Promise<void> {
    return this.run(actor, id, 'ASSIGN', async ({ tx, ticket, settings }) => {
      const { companyId } = actor;
      const technician = await this.tickets.findTechnician(tx, companyId, input.technicianId);
      const hours = hoursFor(input.priority, settings);
      // Another priority moves the limit, and waiting time that was added before stays in it.
      const change = hours - hoursFor(ticket.priority, settings);
      if (ticket.report) {
        await tx.serviceReport.update({
          where: { companyId_id: { companyId, id: ticket.report.id } },
          data: { technicianId: technician.id },
        });
      }
      return {
        event: 'ASSIGNED',
        details: { technician: technician.name, priority: input.priority, hours },
        data: {
          assignedToId: technician.id,
          priority: input.priority,
          dueAt: addHours(ticket.dueAt, change),
          status: ticket.status === 'OPEN' ? 'ASSIGNED' : ticket.status,
        },
      };
    });
  }

  /** The asset is under repair from now on, and the service report begins. */
  start(actor: Actor, id: string): Promise<void> {
    return this.run(actor, id, 'START', async ({ tx, ticket, now }) => {
      const { companyId } = actor;
      const assetStatus = await this.putUnderRepair(tx, actor, ticket.assetId);
      await tx.serviceReport.create({
        data: {
          companyId,
          reportNo: await nextCode(tx, companyId, 'SR'),
          ticketId: id,
          technicianId: ticket.assignedToId ?? actor.user.id,
          startedAt: now,
        },
      });
      return { event: 'STARTED', data: { status: 'IN_PROGRESS', assetStatus } };
    });
  }

  askApproval(actor: Actor, id: string, note: string | null): Promise<void> {
    return this.run(actor, id, 'ASK_APPROVAL', async ({ tx, ticket, settings }) => {
      const amount = ticket.report!.totalCost;
      await tx.approval.create({
        data: {
          companyId: actor.companyId,
          ticketId: id,
          amount,
          note,
          requestedById: actor.user.id,
        },
      });
      return {
        event: 'APPROVAL_ASKED',
        note,
        details: { amount: amount.toNumber(), limit: settings.approvalLimit },
        data: { status: 'WAITING_APPROVAL' },
      };
    });
  }

  decide(actor: Actor, id: string, { isApproved, reason }: DecisionInput): Promise<void> {
    return this.run(actor, id, 'DECIDE', async ({ tx, ticket, now }) => {
      const approval = ticket.approvals[0]!;
      const status = isApproved ? 'APPROVED' : 'REJECTED';
      await tx.approval.update({
        where: { id: approval.id, companyId: actor.companyId },
        data: { status, reason, decidedById: actor.user.id, decidedAt: now },
      });
      return {
        event: status,
        note: reason,
        details: { amount: approval.amount.toNumber() },
        data: { status: 'IN_PROGRESS' },
      };
    });
  }

  wait(actor: Actor, id: string, { note, until }: WaitTicketInput): Promise<void> {
    return this.run(actor, id, 'WAIT', ({ now }) => ({
      event: 'WAITING_PARTS',
      note,
      details: until ? { until } : {},
      data: {
        status: 'WAITING_PARTS',
        waitingNote: note,
        waitingUntil: until ? new Date(until) : null,
        ...pauseClock(now),
      },
    }));
  }

  resume(actor: Actor, id: string): Promise<void> {
    return this.run(actor, id, 'RESUME', ({ ticket, now }) => ({
      event: 'RESUMED',
      data: { status: 'IN_PROGRESS', ...resumeClock(ticket, now) },
    }));
  }

  /** The technician is done. The user still has to say that it works. */
  resolve(actor: Actor, id: string): Promise<void> {
    return this.run(actor, id, 'RESOLVE', async ({ tx, ticket, now }) => {
      const report = ticket.report!;
      if (!report.diagnosis || !report.workDone) {
        throw new AppException('VALIDATION_FAILED', {
          ...(!report.diagnosis && { diagnosis: 'required' }),
          ...(!report.workDone && { workDone: 'required' }),
        });
      }
      // Parts of a cost that was approved after the last save leave the store now.
      await this.stock.syncReport(tx, actor, report.id, true);
      await tx.serviceReport.update({
        where: { companyId_id: { companyId: actor.companyId, id: report.id } },
        data: { finishedAt: now },
      });
      return {
        event: 'RESOLVED',
        note: report.workDone.slice(0, 500),
        details: { lateMinutes: lateMinutes(ticket, now) },
        data: { status: 'RESOLVED', resolvedAt: now, ...pauseClock(now) },
      };
    });
  }

  confirm(actor: Actor, id: string): Promise<void> {
    return this.run(actor, id, 'CONFIRM', async ({ tx, ticket, now }) => {
      await this.returnToUse(tx, actor.companyId, ticket, actor);
      return { event: 'CLOSED', data: { status: 'CLOSED', closedAt: now } };
    });
  }

  /** The problem is still there. The same technician goes on with the same report. */
  reopen(actor: Actor, id: string, note: string): Promise<void> {
    return this.run(actor, id, 'REOPEN', async ({ tx, ticket, now }) => {
      await tx.serviceReport.update({
        where: { companyId_id: { companyId: actor.companyId, id: ticket.report!.id } },
        data: { finishedAt: null },
      });
      return {
        event: 'REOPENED',
        note,
        data: { status: 'IN_PROGRESS', resolvedAt: null, ...resumeClock(ticket, now) },
      };
    });
  }

  /** For a ticket raised by mistake or twice. Only before the work starts. */
  cancel(actor: Actor, id: string, note: string): Promise<void> {
    return this.run(actor, id, 'CANCEL', ({ now }) => ({
      event: 'CANCELLED',
      note,
      data: { status: 'CLOSED', closedAt: now, ...pauseClock(now) },
    }));
  }

  /** Closes what the user did not answer for some days (SRS section 5). Returns how many. */
  autoClose(companyId: string, now = new Date()): Promise<number> {
    return this.db.forCompany(companyId, async (tx) => {
      const { autoCloseDays } = await this.settings.getInTx(tx, companyId);
      const due = await tx.ticket.findMany({
        where: {
          companyId,
          status: 'RESOLVED',
          resolvedAt: { lte: addHours(now, -24 * autoCloseDays) },
        },
        select: { id: true },
        take: 100,
      });
      let closed = 0;
      for (const { id } of due) {
        const ticket = await this.lock(tx, companyId, { id });
        // The user may have answered a moment ago.
        if (ticket?.status !== 'RESOLVED') continue;
        await this.returnToUse(tx, companyId, ticket);
        await this.save(tx, companyId, id, null, {
          event: 'AUTO_CLOSED',
          data: { status: 'CLOSED', closedAt: now },
        });
        closed += 1;
      }
      return closed;
    });
  }

  /** Runs `change` on a ticket the user may see, if `action` is allowed to this user right now. */
  async run(
    actor: Actor,
    id: string,
    action: TicketAction,
    change: (step: Step) => Promise<StepResult> | StepResult,
  ): Promise<void> {
    await this.db.forCompany(actor.companyId, async (tx) => {
      const { ticket, settings } = await this.claim(tx, actor, id, action);
      const result = await change({ tx, ticket, settings, now: new Date() });
      await this.save(tx, actor.companyId, id, actor.user.id, result);
    });
  }

  /** Locks the ticket until the end of the transaction, so two people can not act at once. */
  async claim(tx: Tx, { companyId, user }: Actor, id: string, action: TicketAction) {
    const ticket = await this.lock(tx, companyId, { AND: [await ticketScope(tx, user), { id }] });
    if (!ticket) throw new AppException('NOT_FOUND');
    const settings = await this.settings.getInTx(tx, companyId);
    if (!actionsFor(ticket, user, settings).includes(action)) {
      throw new AppException('NOT_POSSIBLE_NOW');
    }
    return { ticket, settings };
  }

  private async lock(tx: Tx, companyId: string, where: Prisma.TicketWhereInput) {
    const found = await tx.ticket.findFirst({ where, select: { id: true } });
    if (!found) return null;
    await tx.$queryRaw`
      SELECT 1 FROM tickets
      WHERE company_id = ${companyId}::uuid AND id = ${found.id}::uuid
      FOR UPDATE`;
    // Read after the lock: this is what the one before us left behind.
    return tx.ticket.findUniqueOrThrow({
      where: { companyId_id: { companyId, id: found.id } },
      include: TICKET_STATE,
    });
  }

  private async save(
    tx: Tx,
    companyId: string,
    id: string,
    userId: string | null,
    { data, event, note, details = {} }: StepResult,
  ): Promise<void> {
    await tx.ticket.update({ where: { companyId_id: { companyId, id } }, data });
    await tx.ticketLog.create({
      data: { companyId, ticketId: id, userId, event, note, details: { ...details } },
    });
    await this.alerts.tell(tx, companyId, id, { event, userId, note });
  }

  /** Returns the status to go back to. */
  private async putUnderRepair(tx: Tx, actor: Actor, assetId: string): Promise<AssetStatus | null> {
    const { companyId } = actor;
    const { status } = await tx.asset.findUniqueOrThrow({
      where: { companyId_id: { companyId, id: assetId } },
    });
    if (status === 'SCRAPPED') throw new AppException('ASSET_IS_SCRAPPED');
    if (status === 'UNDER_REPAIR') {
      const other = await tx.ticket.findFirst({
        where: { companyId, assetId, status: { not: 'CLOSED' }, assetStatus: { not: null } },
      });
      return other?.assetStatus ?? null;
    }
    await this.setAssetStatus(tx, companyId, assetId, status, 'UNDER_REPAIR', actor);
    return status;
  }

  private async returnToUse(
    tx: Tx,
    companyId: string,
    { id, assetId, assetStatus }: TicketState,
    actor?: Actor,
  ): Promise<void> {
    const { status } = await tx.asset.findUniqueOrThrow({
      where: { companyId_id: { companyId, id: assetId } },
    });
    const otherRepairs = await tx.ticket.count({
      where: {
        companyId,
        assetId,
        id: { not: id },
        status: { not: 'CLOSED' },
        report: { isNot: null },
      },
    });
    if (status !== 'UNDER_REPAIR' || otherRepairs > 0) return;
    // A repaired machine works again, even if it was marked as damaged before.
    const next = assetStatus === 'IN_STOCK' ? 'IN_STOCK' : 'ACTIVE';
    await this.setAssetStatus(tx, companyId, assetId, status, next, actor);
  }

  private async setAssetStatus(
    tx: Tx,
    companyId: string,
    assetId: string,
    before: AssetStatus,
    after: AssetStatus,
    actor?: Actor,
  ): Promise<void> {
    await tx.asset.update({
      where: { companyId_id: { companyId, id: assetId } },
      data: { status: after },
    });
    await this.audit.record(tx, {
      companyId,
      userId: actor?.user.id ?? null,
      ipAddress: actor?.ipAddress,
      action: 'UPDATE',
      entity: 'asset',
      entityId: assetId,
      before: { status: before },
      after: { status: after },
    });
  }
}
