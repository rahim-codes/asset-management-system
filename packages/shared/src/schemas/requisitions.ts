import { z } from 'zod';
import {
  listQuerySchema,
  optionalDate,
  optionalId,
  optionalText,
  requiredText,
  type Page,
} from './fields.js';

/** PERMANENT: it becomes theirs (FR-35). LOAN: it comes back on a day (FR-36). */
export const REQUISITION_KINDS = ['PERMANENT', 'LOAN'] as const;
export type RequisitionKind = (typeof REQUISITION_KINDS)[number];

/** APPROVED: waits until the store hands the assets out. */
export const REQUISITION_STATUSES = [
  'PENDING',
  'APPROVED',
  'DONE',
  'REJECTED',
  'CANCELLED',
] as const;
export type RequisitionStatus = (typeof REQUISITION_STATUSES)[number];
export type RequisitionAction = 'DECIDE' | 'CANCEL' | 'ISSUE' | 'FINISH';

export const requisitionSchema = z
  .object({
    kind: z.enum(REQUISITION_KINDS),
    /** Who gets it. Left out by people who only ask for themselves. */
    departmentId: optionalId,
    /** Empty: for the whole department. */
    employeeId: optionalId,
    reason: requiredText(300),
    returnBy: optionalDate,
    items: z
      .array(z.object({ categoryId: z.uuid(), quantity: z.coerce.number().int().min(1).max(50) }))
      .min(1)
      .max(20),
  })
  .refine(({ kind, returnBy }) => kind === 'PERMANENT' || returnBy, {
    path: ['returnBy'],
    message: 'when does it come back',
  })
  .refine(({ items }) => new Set(items.map((item) => item.categoryId)).size === items.length, {
    path: ['items'],
    message: 'one line for each category',
  });
export type RequisitionInput = z.infer<typeof requisitionSchema>;

export const issueSchema = z.object({
  items: z
    .array(z.object({ itemId: z.uuid(), assetId: z.uuid() }))
    .min(1)
    .max(100),
});
export type IssueInput = z.infer<typeof issueSchema>;

/** Finished although not everything was given. */
export const finishRequisitionSchema = z.object({ note: optionalText(300) });
export type FinishRequisitionInput = z.infer<typeof finishRequisitionSchema>;

export const requisitionQuerySchema = listQuerySchema.extend({
  status: z.enum(REQUISITION_STATUSES).optional(),
});
export type RequisitionQuery = z.infer<typeof requisitionQuerySchema>;

export interface RequisitionItem {
  id: string;
  category: { id: string; name: string; nameBn: string | null };
  quantity: number;
  issued: { assetCode: string; name: string; paperNo: string; issuedAt: string }[];
}

export interface RequisitionRow {
  id: string;
  requisitionNo: string;
  kind: RequisitionKind;
  status: RequisitionStatus;
  department: string;
  employee: string | null;
  reason: string;
  returnBy: string | null;
  items: RequisitionItem[];
  requestedBy: string;
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  finishNote: string | null;
  actions: RequisitionAction[];
}

export interface RequisitionList extends Page<RequisitionRow> {
  counts: Record<RequisitionStatus, number>;
}

/** What the store has for a request. */
export interface IssueOption {
  id: string;
  assetCode: string;
  name: string;
  model: string | null;
  categoryId: string;
}
