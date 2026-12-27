import { z } from 'zod';
import type { AssetStatus } from './assets.js';
import {
  listQuerySchema,
  optionalDate,
  optionalId,
  optionalMoney,
  optionalText,
  requiredText,
  type Page,
} from './fields.js';

interface NamedRef {
  id: string;
  name: string;
}
interface AssetRef {
  id: string;
  assetCode: string;
  name: string;
}

/** Yes or no from somebody else than the person who asked. A no needs a reason. */
export const requestDecisionSchema = z
  .object({ isApproved: z.boolean(), note: optionalText(500) })
  .refine(({ isApproved, note }) => isApproved || note, { path: ['note'], message: 'why not' });
export type RequestDecisionInput = z.infer<typeof requestDecisionSchema>;

// ---------------------------------------------------------------- Transfer (FR-25)

/** PENDING: waits for approval. APPROVED: waits until the new user or department has it. */
export const TRANSFER_STATUSES = ['PENDING', 'APPROVED', 'DONE', 'REJECTED', 'CANCELLED'] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

/** RETURN: an employee gave it back, so it is in stock again. Needs no approval. */
export type TransferKind = 'TRANSFER' | 'RETURN';
export type TransferAction = 'DECIDE' | 'RECEIVE' | 'CANCEL';

export const transferSchema = z
  .object({
    assetId: z.uuid(),
    toBranchId: z.uuid(),
    toDepartmentId: z.uuid(),
    toLocationId: optionalId,
    /** Empty: the whole department uses it, or it goes to stock. */
    toEmployeeId: optionalId,
    toStock: z.boolean().default(false),
    reason: requiredText(300),
  })
  .refine(({ toStock, toEmployeeId }) => !(toStock && toEmployeeId), {
    path: ['toStock'],
    message: 'an asset with a user is not in stock',
  });
export type TransferInput = z.infer<typeof transferSchema>;

export const transferQuerySchema = listQuerySchema.extend({
  status: z.enum(TRANSFER_STATUSES).optional(),
});
export type TransferQuery = z.infer<typeof transferQuerySchema>;

export interface TransferPlace {
  department: string;
  location: string | null;
  employee: string | null;
}

export interface TransferRow {
  id: string;
  transferNo: string;
  kind: TransferKind;
  status: TransferStatus;
  asset: AssetRef & { model: string | null; serialNo: string | null };
  from: TransferPlace;
  to: TransferPlace & { isStock: boolean };
  reason: string;
  requestedBy: string;
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  receivedBy: string | null;
  receivedAt: string | null;
  /** What this user can do with it now. */
  actions: TransferAction[];
}

export interface TransferList extends Page<TransferRow> {
  counts: Record<TransferStatus, number>;
}

// ---------------------------------------------------------------- Clearance (FR-26)

export const takeBackSchema = z.object({
  items: z
    .array(z.object({ assetId: z.uuid(), isDamaged: z.boolean().default(false) }))
    .min(1)
    .max(200),
  note: optionalText(300),
});
export type TakeBackInput = z.infer<typeof takeBackSchema>;

export interface ClearanceAsset extends AssetRef {
  model: string | null;
  serialNo: string | null;
  status: AssetStatus;
}

export interface Clearance {
  employee: NamedRef & {
    employeeNo: string;
    designation: string | null;
    department: string;
    isActive: boolean;
  };
  /** Still with the employee. */
  holding: ClearanceAsset[];
  /** Standby assets. These are given back in the list of standby assets. */
  lent: LoanRow[];
  /** Given back in the last 90 days. */
  returned: (AssetRef & { transferNo: string; receivedBy: string | null; receivedAt: string })[];
}
export const CLEARANCE_DAYS = 90;

// ---------------------------------------------------------------- Standby (FR-31)

export const standbySchema = z.object({
  ticketId: z.uuid(),
  assetId: z.uuid(),
  returnBy: optionalDate,
});
export type StandbyInput = z.infer<typeof standbySchema>;

export const loanReturnSchema = z.object({ isDamaged: z.boolean().default(false) });
export type LoanReturnInput = z.infer<typeof loanReturnSchema>;

/** DUE: the repair is finished or the day has passed, but the standby asset is not back. */
export const LOAN_STATUSES = ['OUT', 'DUE', 'RETURNED'] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const loanQuerySchema = listQuerySchema.extend({
  /** OUT includes the ones that are due. */
  status: z.enum(LOAN_STATUSES).optional(),
  ticketId: z.uuid().optional(),
  /** STANDBY: during a repair. REQUEST: somebody asked for it for some days. */
  kind: z.enum(['STANDBY', 'REQUEST']).optional(),
});
export type LoanQuery = z.infer<typeof loanQuerySchema>;

export interface LoanRow {
  id: string;
  loanNo: string;
  status: LoanStatus;
  asset: AssetRef;
  /** The asset it stands in for. */
  insteadOf: AssetRef | null;
  ticketNo: string | null;
  isRepaired: boolean;
  department: string;
  employee: string | null;
  givenBy: string;
  givenAt: string;
  returnBy: string | null;
  returnedAt: string | null;
}

export interface LoanList extends Page<LoanRow> {
  counts: Record<LoanStatus, number>;
}

// ---------------------------------------------------------------- Scrap (FR-32)

export const SCRAP_REASONS = ['BROKEN', 'TOO_COSTLY', 'OUTDATED', 'LOST', 'OTHER'] as const;
export type ScrapReason = (typeof SCRAP_REASONS)[number];

export const SCRAP_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
export type ScrapStatus = (typeof SCRAP_STATUSES)[number];
export type ScrapAction = 'DECIDE' | 'CANCEL' | 'SELL';

export const scrapSchema = z
  .object({
    assetId: z.uuid(),
    reason: z.enum(SCRAP_REASONS),
    note: optionalText(500),
  })
  .refine(({ reason, note }) => reason !== 'OTHER' || note, { path: ['note'], message: 'why' });
export type ScrapInput = z.infer<typeof scrapSchema>;

export const scrapSaleSchema = z.object({
  /** Zero when it was thrown away. */
  price: optionalMoney.refine((value) => value !== null, 'required'),
  buyer: optionalText(150),
  soldOn: z.iso.date(),
});
export type ScrapSaleInput = z.infer<typeof scrapSaleSchema>;

export const scrapQuerySchema = listQuerySchema.extend({
  status: z.enum(SCRAP_STATUSES).optional(),
});
export type ScrapQuery = z.infer<typeof scrapQuerySchema>;

export interface ScrapRow {
  id: string;
  scrapNo: string;
  status: ScrapStatus;
  asset: AssetRef;
  department: string;
  reason: ScrapReason;
  note: string | null;
  purchasePrice: string | null;
  /** Null for users who may not see repair costs. */
  repairCost: string | null;
  requestedBy: string;
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  salePrice: string | null;
  buyer: string | null;
  soldOn: string | null;
  actions: ScrapAction[];
}

export interface ScrapList extends Page<ScrapRow> {
  counts: Record<ScrapStatus, number>;
  /** Of everything that was sold. */
  soldFor: string;
}
