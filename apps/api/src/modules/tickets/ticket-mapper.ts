import type {
  ApprovalRow,
  CompanySettings,
  ServiceReport,
  ServiceReportRow,
  SessionUser,
  TicketDetail,
  TicketLogDetails,
  TicketPerson,
  TicketRow,
} from '@ams/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { actionsFor, needsApproval } from './ticket-rules.js';

const ref = { select: { id: true, name: true } } as const;
const localRef = { select: { id: true, name: true, nameBn: true } } as const;
const person = {
  select: {
    id: true,
    name: true,
    role: { select: { name: true } },
    employee: { select: { designation: true } },
  },
} as const;

export const TICKET_ROW_INCLUDE = {
  asset: {
    select: {
      assetCode: true,
      name: true,
      location: { select: { name: true } },
      employee: { select: { name: true } },
    },
  },
  department: ref,
  problemType: localRef,
  assignedTo: person,
} satisfies Prisma.TicketInclude;

export const TICKET_DETAIL_INCLUDE = {
  ...TICKET_ROW_INCLUDE,
  raisedBy: person,
  photos: { orderBy: { createdAt: 'asc' } },
  logs: { include: { user: { select: { name: true } } }, orderBy: { id: 'asc' } },
  report: { include: { parts: { include: { part: localRef }, orderBy: { id: 'asc' } } } },
  approvals: {
    include: { requestedBy: person, decidedBy: person },
    orderBy: { createdAt: 'desc' },
  },
} satisfies Prisma.TicketInclude;

export const REPORT_ROW_INCLUDE = {
  technician: ref,
  ticket: {
    select: {
      ticketNo: true,
      status: true,
      asset: { select: { assetCode: true, name: true } },
      department: ref,
      problemType: localRef,
    },
  },
} satisfies Prisma.ServiceReportInclude;

type RowSource = Prisma.TicketGetPayload<{ include: typeof TICKET_ROW_INCLUDE }>;
type DetailSource = Prisma.TicketGetPayload<{ include: typeof TICKET_DETAIL_INCLUDE }>;
type ReportSource = NonNullable<DetailSource['report']>;
type ReportRowSource = Prisma.ServiceReportGetPayload<{ include: typeof REPORT_ROW_INCLUDE }>;

const toIso = (date: Date | null) => date?.toISOString() ?? null;

const toPerson = ({ id, name, role, employee }: DetailSource['raisedBy']): TicketPerson => ({
  id,
  name,
  title: employee?.designation ?? role.name,
});

/** Rounded to whole paisa for each line, so the lines on paper add up to the total. */
export const lineTotal = (quantity: Prisma.Decimal, unitPrice: Prisma.Decimal) =>
  quantity.times(unitPrice).toDecimalPlaces(2);

export const toTicketRow = (ticket: RowSource): TicketRow => ({
  id: ticket.id,
  ticketNo: ticket.ticketNo,
  status: ticket.status,
  priority: ticket.priority,
  asset: {
    assetCode: ticket.asset.assetCode,
    name: ticket.asset.name,
    location: ticket.asset.location?.name ?? null,
    employee: ticket.asset.employee?.name ?? null,
  },
  department: ticket.department,
  problem: ticket.problemType,
  assignedTo: ticket.assignedTo && { id: ticket.assignedTo.id, name: ticket.assignedTo.name },
  waitingNote: ticket.waitingNote,
  waitingUntil: toIso(ticket.waitingUntil)?.slice(0, 10) ?? null,
  dueAt: ticket.dueAt.toISOString(),
  pausedAt: toIso(ticket.pausedAt),
  createdAt: ticket.createdAt.toISOString(),
  closedAt: toIso(ticket.closedAt),
});

const toReport = (report: ReportSource): ServiceReport => ({
  id: report.id,
  reportNo: report.reportNo,
  diagnosis: report.diagnosis,
  workDone: report.workDone,
  labourCost: report.labourCost.toString(),
  otherCost: report.otherCost.toString(),
  otherCostNote: report.otherCostNote,
  vendorCost: report.vendorCost.toString(),
  parts: report.parts.map(({ id, partId, part, description, quantity, unitPrice }) => ({
    id,
    partId,
    name: part?.name ?? description ?? '',
    nameBn: part?.nameBn ?? null,
    quantity: quantity.toString(),
    unitPrice: unitPrice.toString(),
    total: lineTotal(quantity, unitPrice).toString(),
  })),
  totalCost: report.totalCost.toString(),
  startedAt: report.startedAt.toISOString(),
  finishedAt: toIso(report.finishedAt),
});

const toApproval = (approval: DetailSource['approvals'][number]): ApprovalRow => ({
  status: approval.status,
  amount: approval.amount.toString(),
  note: approval.note,
  reason: approval.reason,
  requestedBy: toPerson(approval.requestedBy),
  decidedBy: approval.decidedBy && toPerson(approval.decidedBy),
});

export function toTicketDetail(
  ticket: DetailSource,
  user: SessionUser,
  settings: CompanySettings,
): TicketDetail {
  // The person who raised it sees what happens, but not what it costs.
  const seesCost = user.permissions.includes('service_reports.view');
  const [approval] = ticket.approvals;
  return {
    ...toTicketRow(ticket),
    description: ticket.description,
    raisedBy: toPerson(ticket.raisedBy),
    technician: ticket.assignedTo && toPerson(ticket.assignedTo),
    resolvedAt: toIso(ticket.resolvedAt),
    waitingMinutes: ticket.waitingMinutes,
    photos: ticket.photos.map(({ id, type, fileName }) => ({ id, type, fileName })),
    logs: ticket.logs.map(({ id, event, user: by, note, createdAt, details }) => {
      const { amount, limit, ...open } = details as TicketLogDetails;
      return {
        id,
        event,
        user: by?.name ?? null,
        note,
        createdAt: createdAt.toISOString(),
        details: seesCost ? { ...open, amount, limit } : open,
      };
    }),
    report: ticket.report && seesCost ? toReport(ticket.report) : null,
    approval: approval && seesCost ? toApproval(approval) : null,
    needsApproval: seesCost && needsApproval(ticket, settings),
    approvalLimit: settings.approvalLimit,
    autoCloseDays: settings.autoCloseDays,
    actions: actionsFor(ticket, user, settings),
  };
}

export const toReportRow = ({ ticket, ...report }: ReportRowSource): ServiceReportRow => ({
  id: report.id,
  reportNo: report.reportNo,
  ticketNo: ticket.ticketNo,
  status: ticket.status,
  asset: ticket.asset,
  department: ticket.department,
  problem: ticket.problemType,
  technician: report.technician,
  totalCost: report.totalCost.toString(),
  startedAt: report.startedAt.toISOString(),
  finishedAt: toIso(report.finishedAt),
});
