import {
  canManageTickets,
  type CompanySettings,
  type SessionUser,
  type TicketAction,
  type TicketPriority,
  type TicketStatus,
} from '@ams/shared';
import type { Approval, Prisma, ServiceReport, Ticket } from '../../generated/prisma/client.js';

/** What the rules look at. Load every ticket that will change with this. */
export const TICKET_STATE = {
  report: true,
  approvals: { orderBy: { createdAt: 'desc' } },
} satisfies Prisma.TicketInclude;
export type TicketState = Ticket & { report: ServiceReport | null; approvals: Approval[] };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const addHours = (date: Date, hours: number) => new Date(date.getTime() + hours * HOUR);

export const hoursFor = (priority: TicketPriority, settings: CompanySettings) =>
  priority === 'URGENT' ? settings.urgentTicketHours : settings.normalTicketHours;

/** SRS section 6: a cost over the limit needs an approval that covers all of it. */
export function needsApproval(
  { report, approvals }: Pick<TicketState, 'report' | 'approvals'>,
  { approvalLimit }: CompanySettings,
): boolean {
  if (!report || report.totalCost.lessThanOrEqualTo(approvalLimit)) return false;
  return !approvals.some(
    ({ status, amount }) => status === 'APPROVED' && amount.greaterThanOrEqualTo(report.totalCost),
  );
}

/**
 * The whole workflow in one place. The screens show these actions as buttons and the API refuses
 * every other one. The caller has checked already that the user may see the ticket.
 */
export function actionsFor(
  ticket: TicketState,
  user: SessionUser,
  settings: CompanySettings,
): TicketAction[] {
  const isManager = canManageTickets(user);
  const isRequester = ticket.raisedById === user.id && user.permissions.includes('tickets.add');
  // The assigned technician. A role that may do both, such as Super Admin, can step in.
  const isWorker =
    user.permissions.includes('service_reports.edit') &&
    (ticket.assignedToId === user.id || isManager);

  const allowed: Partial<Record<TicketAction, boolean>> = {};
  switch (ticket.status) {
    case 'OPEN':
      allowed.ASSIGN = isManager;
      allowed.CANCEL = isManager || isRequester;
      break;
    case 'ASSIGNED':
      allowed.ASSIGN = isManager;
      allowed.START = isWorker;
      allowed.CANCEL = isManager;
      break;
    case 'IN_PROGRESS': {
      const isOverLimit = needsApproval(ticket, settings);
      allowed.ASSIGN = isManager;
      allowed.EDIT_REPORT = isWorker;
      allowed.ASK_APPROVAL = isWorker && isOverLimit;
      allowed.WAIT = isWorker && !isOverLimit;
      allowed.SEND_TO_VENDOR = user.permissions.includes('gate_pass.add');
      allowed.RESOLVE = isWorker && !isOverLimit;
      break;
    }
    case 'WAITING_APPROVAL':
      // Nobody approves their own request.
      allowed.DECIDE =
        user.permissions.includes('service_reports.approve') &&
        ticket.approvals[0]?.requestedById !== user.id;
      break;
    case 'WAITING_PARTS':
      allowed.ASSIGN = isManager;
      allowed.RESUME = isWorker;
      break;
    case 'AT_VENDOR':
      // The work goes on when the gate pass is closed.
      allowed.ASSIGN = isManager;
      allowed.RETURN_FROM_VENDOR = user.permissions.includes('gate_pass.edit');
      break;
    case 'RESOLVED':
      allowed.CONFIRM = isManager || isRequester;
      allowed.REOPEN = isManager || isRequester;
      break;
    case 'CLOSED':
      break;
  }
  return (Object.keys(allowed) as TicketAction[]).filter((action) => allowed[action]);
}

/** Stops the time limit: waiting for parts, a vendor or the user is not the technician's time. */
export const pauseClock = (now: Date) => ({ pausedAt: now });

/** Starts it again. The limit moves by exactly the time it stood still. */
export function resumeClock(
  {
    dueAt,
    pausedAt,
    waitingMinutes,
    status,
  }: Pick<Ticket, 'dueAt' | 'pausedAt' | 'waitingMinutes' | 'status'>,
  now: Date,
) {
  const stoodStill = pausedAt ? now.getTime() - pausedAt.getTime() : 0;
  const wasWaiting = (['WAITING_PARTS', 'AT_VENDOR'] as TicketStatus[]).includes(status);
  return {
    dueAt: new Date(dueAt.getTime() + stoodStill),
    pausedAt: null,
    waitingMinutes: waitingMinutes + (wasWaiting ? Math.round(stoodStill / MINUTE) : 0),
    waitingNote: null,
    waitingUntil: null,
  };
}

/** Undefined when the work was done in time. */
export function lateMinutes({ dueAt }: Pick<Ticket, 'dueAt'>, now: Date): number | undefined {
  const minutes = Math.round((now.getTime() - dueAt.getTime()) / MINUTE);
  return minutes > 0 ? minutes : undefined;
}
