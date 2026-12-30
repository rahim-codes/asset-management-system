import { z } from 'zod';
import type { SessionUser } from '../types/auth.js';
import type { AssetStatus } from './assets.js';
import { listQuerySchema, optionalDate, optionalId, optionalText, requiredText } from './fields.js';
import type { MasterOption } from './master.js';
import type { CompanySettings } from './settings.js';

export const TICKET_STATUSES = [
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'WAITING_APPROVAL',
  'WAITING_PARTS',
  'AT_VENDOR',
  'RESOLVED',
  'CLOSED',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** Which color a status has, on every screen. */
export const TICKET_STATUS_TONES = {
  OPEN: 'warn',
  ASSIGNED: 'neutral',
  IN_PROGRESS: 'good',
  WAITING_APPROVAL: 'warn',
  WAITING_PARTS: 'neutral',
  AT_VENDOR: 'neutral',
  RESOLVED: 'good',
  CLOSED: 'neutral',
} as const satisfies Record<TicketStatus, string>;

/** Work is still to be done. A resolved ticket only waits for the user. */
export const UNFINISHED_TICKET_STATUSES = [
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'WAITING_APPROVAL',
  'WAITING_PARTS',
  'AT_VENDOR',
] as const satisfies readonly TicketStatus[];

/** Columns of the ticket board, from left to right. */
export const BOARD_COLUMNS = {
  open: ['OPEN'],
  assigned: ['ASSIGNED'],
  inProgress: ['IN_PROGRESS'],
  waiting: ['WAITING_APPROVAL', 'WAITING_PARTS', 'AT_VENDOR'],
  resolved: ['RESOLVED'],
} as const satisfies Record<string, readonly TicketStatus[]>;
export type BoardColumn = keyof typeof BOARD_COLUMNS;

export const TICKET_PRIORITIES = ['NORMAL', 'URGENT'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

/** What can happen to a ticket. The API tells for each ticket which of them this user may do now. */
export const TICKET_ACTIONS = [
  'ASSIGN',
  'START',
  'EDIT_REPORT',
  'ASK_APPROVAL',
  'DECIDE',
  'WAIT',
  'RESUME',
  'SEND_TO_VENDOR',
  'RETURN_FROM_VENDOR',
  'RESOLVE',
  'CONFIRM',
  'REOPEN',
  'CANCEL',
] as const;
export type TicketAction = (typeof TICKET_ACTIONS)[number];

export const TICKET_EVENTS = [
  'OPENED',
  'ASSIGNED',
  'STARTED',
  'APPROVAL_ASKED',
  'APPROVED',
  'REJECTED',
  'WAITING_PARTS',
  'AT_VENDOR',
  'RESUMED',
  'RESOLVED',
  'REOPENED',
  'CLOSED',
  'AUTO_CLOSED',
  'CANCELLED',
] as const;
export type TicketEvent = (typeof TICKET_EVENTS)[number];

/** Technicians also have tickets.edit, for their own tickets. Giving work to others needs a wider view. */
export const canManageTickets = ({ permissions, role }: SessionUser) =>
  permissions.includes('tickets.edit') && role.dataScope !== 'OWN';

/** People who only report problems. The repair is done when they say so. */
export const onlyRaisesTickets = ({ permissions, role }: SessionUser) =>
  permissions.includes('tickets.add') &&
  !permissions.includes('service_reports.add') &&
  role.dataScope !== 'ALL';

/** FR-41: how the same problem was solved before. No cost: a technician may not see that of others. */
export interface EarlierSolution {
  id: string;
  ticketNo: string;
  finishedOn: string;
  asset: { assetCode: string; name: string; model: string | null };
  isSameAsset: boolean;
  technician: string;
  diagnosis: string | null;
  workDone: string | null;
  parts: { name: string; nameBn: string | null }[];
}

// ---------------------------------------------------------------- Input

export const newTicketSchema = z.object({
  assetId: z.uuid(),
  problemTypeId: z.uuid(),
  priority: z.enum(TICKET_PRIORITIES).default('NORMAL'),
  /** Must be filled in when the problem is "Other". */
  description: optionalText(1000),
  /** From the phone. The same key again gives the same ticket back instead of a second one. */
  clientKey: z.uuid().optional(),
});
export type NewTicketInput = z.infer<typeof newTicketSchema>;

export const assignTicketSchema = z.object({
  technicianId: z.uuid(),
  priority: z.enum(TICKET_PRIORITIES),
});
export type AssignTicketInput = z.infer<typeof assignTicketSchema>;

export const waitTicketSchema = z.object({
  /** Which part. */
  note: requiredText(200),
  /** When it is expected back. */
  until: optionalDate,
});
export type WaitTicketInput = z.infer<typeof waitTicketSchema>;

export const ticketNoteSchema = z.object({ note: requiredText(500) });
export type TicketNoteInput = z.infer<typeof ticketNoteSchema>;
export const optionalNoteSchema = z.object({ note: optionalText(500) });
export type OptionalNoteInput = z.infer<typeof optionalNoteSchema>;

export const decisionSchema = z
  .object({ isApproved: z.boolean(), reason: optionalText(500) })
  .refine(({ isApproved, reason }) => isApproved || reason, {
    path: ['reason'],
    message: 'say why',
  });
export type DecisionInput = z.infer<typeof decisionSchema>;

const amount = (max: number) =>
  z.coerce
    .number()
    .min(0)
    .max(max)
    .refine((value) => Number.isInteger(+(value * 100).toFixed(4)), 'invalid amount');

export const servicePartSchema = z
  .object({
    /** Null for a part that is not in the list. It then needs a description. */
    partId: optionalId,
    description: optionalText(150),
    quantity: amount(1_000_000).refine((value) => value > 0, 'more than zero'),
    unitPrice: amount(1e9),
  })
  .refine(({ partId, description }) => partId || description, {
    path: ['description'],
    message: 'describe a part that is not in the list',
  });

/** Also a draft: only finishing the work needs the two texts. */
export const serviceReportSchema = z.object({
  diagnosis: optionalText(2000),
  workDone: optionalText(2000),
  labourCost: amount(1e9).default(0),
  otherCost: amount(1e9).default(0),
  /** Such as "Transport". */
  otherCostNote: optionalText(100),
  parts: z.array(servicePartSchema).max(50),
});
export type ServiceReportInput = z.infer<typeof serviceReportSchema>;
/** Before the check: numbers may still be text. */
export type ReportFormInput = z.input<typeof serviceReportSchema>;

const filters = {
  departmentId: z.uuid().optional(),
  technicianId: z.uuid().optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  /** Only what this user raised. */
  mine: z.literal('true').optional(),
};
export const boardQuerySchema = z.object(filters);
export type BoardQuery = z.infer<typeof boardQuerySchema>;
export const closedTicketsQuerySchema = listQuerySchema.extend(filters);
export type ClosedTicketsQuery = z.infer<typeof closedTicketsQuerySchema>;
export const serviceReportsQuerySchema = listQuerySchema.extend({
  departmentId: z.uuid().optional(),
  technicianId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
export type ServiceReportsQuery = z.infer<typeof serviceReportsQuerySchema>;

export const TICKET_PHOTO_TYPES = ['PROBLEM', 'BEFORE', 'AFTER'] as const;
export type TicketPhotoType = (typeof TICKET_PHOTO_TYPES)[number];
export const MAX_TICKET_PHOTOS = 12;
export const ticketPhotoSchema = z.object({
  type: z.enum(TICKET_PHOTO_TYPES),
  /** From the phone. The same key again adds no second photo. */
  clientKey: z.uuid().optional(),
});
export type TicketPhotoInput = z.infer<typeof ticketPhotoSchema>;

// ---------------------------------------------------------------- Output

interface NamedRef {
  id: string;
  name: string;
}
interface LocalRef extends NamedRef {
  nameBn: string | null;
}

export interface TicketRow {
  id: string;
  ticketNo: string;
  status: TicketStatus;
  priority: TicketPriority;
  asset: { assetCode: string; name: string; location: string | null; employee: string | null };
  department: NamedRef;
  problem: LocalRef;
  assignedTo: NamedRef | null;
  /** What the work waits for, and until when. */
  waitingNote: string | null;
  waitingUntil: string | null;
  /**
   * The time limit. Waiting for parts, a vendor or the user does not count, so while the clock
   * stands still compare it with pausedAt instead of now.
   */
  dueAt: string;
  pausedAt: string | null;
  createdAt: string;
  closedAt: string | null;
}

/** Minutes until the time limit, less than zero when it is late. The clock may stand still. */
export const minutesLeft = (
  { dueAt, pausedAt }: Pick<TicketRow, 'dueAt' | 'pausedAt'>,
  now: number,
) => (Date.parse(dueAt) - (pausedAt ? Date.parse(pausedAt) : now)) / 60_000;

export interface TicketBoard {
  items: TicketRow[];
  /** All tickets of each column. `items` holds only the most urgent ones when there are many. */
  counts: Record<BoardColumn, number>;
  /** Not finished yet. */
  unfinished: number;
  overdue: number;
}

export interface TicketPerson extends NamedRef {
  /** Designation of the employee, or the name of the role. */
  title: string;
}

export interface TicketLogRow {
  id: string;
  event: TicketEvent;
  user: string | null;
  note: string | null;
  createdAt: string;
  details: TicketLogDetails;
}

/** Facts of that moment. Later changes of a name or a rule do not change the history. */
export interface TicketLogDetails {
  technician?: string;
  priority?: TicketPriority;
  hours?: number;
  amount?: number;
  limit?: number;
  until?: string;
  lateMinutes?: number;
}

export interface TicketPhoto {
  id: string;
  type: TicketPhotoType;
  fileName: string;
}

export interface ServicePartRow {
  id: string;
  partId: string | null;
  name: string;
  nameBn: string | null;
  quantity: string;
  unitPrice: string;
  total: string;
}

export interface ServiceReport {
  id: string;
  reportNo: string;
  diagnosis: string | null;
  workDone: string | null;
  labourCost: string;
  otherCost: string;
  otherCostNote: string | null;
  /** What vendors ask or have asked. Changes only in Vendor repair. */
  vendorCost: string;
  parts: ServicePartRow[];
  totalCost: string;
  startedAt: string;
  finishedAt: string | null;
}

/** The report as text in the fields of a form. */
export interface ReportFormValues {
  diagnosis: string;
  workDone: string;
  labourCost: string;
  otherCost: string;
  otherCostNote: string;
  parts: { partId: string; description: string; quantity: string; unitPrice: string }[];
}

export const EMPTY_REPORT_PART = { partId: '', description: '', quantity: '1', unitPrice: '' };

export const toReportForm = (report: ServiceReport): ReportFormValues => ({
  diagnosis: report.diagnosis ?? '',
  workDone: report.workDone ?? '',
  labourCost: report.labourCost,
  otherCost: report.otherCost,
  otherCostNote: report.otherCostNote ?? '',
  parts: report.parts.map(({ partId, name, quantity, unitPrice }) => ({
    partId: partId ?? '',
    description: partId ? '' : name,
    quantity,
    unitPrice,
  })),
});

const toNumber = (value: unknown) => Number(value) || 0;
const toCents = (value: number) => Math.round(value * 100) / 100;

/** What the report costs while it is being typed. The vendor cost comes from the gate pass. */
export const reportTotal = (
  { parts, labourCost, otherCost }: Pick<ReportFormInput, 'parts' | 'labourCost' | 'otherCost'>,
  vendorCost: string,
) =>
  toCents(
    parts.reduce(
      (sum, { quantity, unitPrice }) => sum + toCents(toNumber(quantity) * toNumber(unitPrice)),
      toNumber(labourCost) + toNumber(otherCost) + toNumber(vendorCost),
    ),
  );

export interface ApprovalRow {
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  amount: string;
  note: string | null;
  reason: string | null;
  requestedBy: TicketPerson;
  decidedBy: TicketPerson | null;
}

export interface TicketDetail extends TicketRow {
  description: string | null;
  raisedBy: TicketPerson;
  technician: TicketPerson | null;
  resolvedAt: string | null;
  /** Time that did not count, waiting for parts or a vendor. */
  waitingMinutes: number;
  photos: TicketPhoto[];
  logs: TicketLogRow[];
  report: ServiceReport | null;
  /** The last one that was asked for. */
  approval: ApprovalRow | null;
  /** The cost is over the limit and nobody has approved that much. */
  needsApproval: boolean;
  approvalLimit: number;
  autoCloseDays: number;
  /** What this user may do with the ticket now. */
  actions: TicketAction[];
}

export interface ServiceReportRow {
  id: string;
  reportNo: string;
  ticketNo: string;
  status: TicketStatus;
  asset: { assetCode: string; name: string };
  department: NamedRef;
  problem: LocalRef;
  technician: NamedRef;
  totalCost: string;
  startedAt: string;
  finishedAt: string | null;
}

export interface TicketAssetOption {
  id: string;
  assetCode: string;
  name: string;
}

/** Problems of this kind of asset first, then the general ones, and "Other" at the end. */
export const problemsFor = (categoryId: string, problems: MasterOption[]): MasterOption[] =>
  problems
    .filter((problem) => !problem.categoryId || problem.categoryId === categoryId)
    .sort(
      (a, b) =>
        Number(a.isOther ?? false) - Number(b.isOther ?? false) ||
        Number(!a.categoryId) - Number(!b.categoryId),
    );

/** What a person sees after scanning a sticker to raise a ticket. No price and no history. */
export interface TicketAsset extends TicketAssetOption {
  status: AssetStatus;
  categoryId: string;
  department: string;
  location: string | null;
  /** FR-15: somebody may have told about it already. */
  openTickets: { ticketNo: string; problem: Omit<LocalRef, 'id'>; createdAt: string }[];
  /** Business rule 3. Null when the warranty is over or not known. */
  warranty: { end: string; supplier: { name: string; phone: string | null } | null } | null;
}

export interface AssetRepairRow {
  id: string;
  ticketNo: string;
  reportNo: string;
  finishedAt: string;
  problem: LocalRef;
  workDone: string | null;
  technician: string;
  cost: string;
}

export interface AssetRepairs {
  /** Tickets that are not closed. */
  openTickets: string[];
  /** Newest first. */
  repairs: AssetRepairRow[];
  repairCost: string;
  repairsLastYear: number;
  /** Out of use in the last 12 months. */
  downtimeHours: number;
  advice: ReplacementAdvice;
}

export interface ReplacementAdvice {
  /** Null when the price is not known. */
  costPercent: number | null;
  costLimit: number;
  repairLimit: number;
  isCostHigh: boolean;
  isRepairedOften: boolean;
}

/** Repair or replace (SRS section 6). */
export function adviseReplacement(
  price: number | null,
  repairCost: number,
  repairsLastYear: number,
  {
    replaceCostPercent,
    replaceRepairCount,
  }: Pick<CompanySettings, 'replaceCostPercent' | 'replaceRepairCount'>,
): ReplacementAdvice {
  const costPercent = price ? (repairCost / price) * 100 : null;
  return {
    costPercent: costPercent === null ? null : Math.round(costPercent),
    costLimit: replaceCostPercent,
    repairLimit: replaceRepairCount,
    isCostHigh: costPercent !== null && costPercent > replaceCostPercent,
    isRepairedOften: repairsLastYear > replaceRepairCount,
  };
}
