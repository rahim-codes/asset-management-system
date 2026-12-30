import { z } from 'zod';
import {
  listQuerySchema,
  optionalId,
  optionalMoney,
  optionalText,
  requiredText,
  type Page,
} from './fields.js';

// ---------------------------------------------------------------- Parts stock

export const STOCK_LEVELS = ['OK', 'LOW', 'FINISHED'] as const;
export type StockLevel = (typeof STOCK_LEVELS)[number];

export const stockLevelOf = (quantity: number, minimum: number): StockLevel => {
  if (quantity <= 0) return 'FINISHED';
  return quantity < minimum ? 'LOW' : 'OK';
};

/** SERVICE is written by the system when a service report uses a part or gives it back. */
export type StockMoveType = 'IN' | 'OUT' | 'SERVICE';

export const stockMoveSchema = z
  .object({
    type: z.enum(['IN', 'OUT']),
    partId: z.uuid(),
    quantity: z.coerce
      .number()
      .positive()
      .max(1_000_000)
      .refine((value) => Number.isInteger(+(value * 100).toFixed(4)), 'two decimals at most'),
    /** For stock in: becomes the last price of the part. */
    unitPrice: optionalMoney,
    supplierId: optionalId,
    /** For stock out: who took it, or why. */
    note: optionalText(200),
  })
  .refine(({ type, note }) => type === 'IN' || note, { path: ['note'], message: 'who or why' });
export type StockMoveInput = z.infer<typeof stockMoveSchema>;

export const stockQuerySchema = listQuerySchema.extend({ level: z.enum(STOCK_LEVELS).optional() });
export type StockQuery = z.infer<typeof stockQuerySchema>;

export interface StockRow {
  id: string;
  partNo: string;
  name: string;
  nameBn: string | null;
  unit: string;
  quantity: string;
  minimumStock: number;
  lastPrice: string | null;
  usedLast30Days: string;
  isActive: boolean;
  level: StockLevel;
}

export interface StockList extends Page<StockRow> {
  counts: Record<StockLevel, number>;
  /** Quantity times last price, of everything in the store. */
  value: string;
  /** Finished or below the minimum, the emptiest first. */
  runningLow: StockRow[];
}

export interface StockMoveRow {
  id: string;
  type: StockMoveType;
  part: { name: string; nameBn: string | null; unit: string };
  /** Below zero when it left the store. */
  quantity: string;
  ticketNo: string | null;
  supplier: string | null;
  note: string | null;
  user: string | null;
  createdAt: string;
}

/** For the service report: what the technician can take. */
export interface StockOption {
  id: string;
  name: string;
  nameBn: string | null;
  unit: string;
  quantity: string;
  lastPrice: string | null;
}

/** A part of a saved report that was switched off later has a name, but no stock. */
export type ReportPartOption = Pick<StockOption, 'id' | 'name' | 'nameBn'> & Partial<StockOption>;

/** Keeps the parts of a report in the list after they were switched off in Setup. */
export const reportPartOptions = (
  parts: StockOption[],
  saved: { partId: string | null; name: string; nameBn: string | null }[],
): ReportPartOption[] => [
  ...parts,
  ...saved.flatMap(({ partId, name, nameBn }) =>
    partId && !parts.some(({ id }) => id === partId) ? [{ id: partId, name, nameBn }] : [],
  ),
];

// ---------------------------------------------------------------- Gate pass

const passFields = {
  supplierId: z.uuid(),
  /** Only a part of the asset goes out, such as "outdoor unit". */
  itemNote: optionalText(150),
  carriedBy: requiredText(100),
  returnBy: z.iso.date(),
};

export const gatePassSchema = z.object({
  assetId: z.uuid(),
  reason: requiredText(200),
  ...passFields,
});
export type GatePassInput = z.infer<typeof gatePassSchema>;

/** For a repair at a vendor. The ticket knows the asset and the problem. */
export const sendToVendorSchema = z.object({
  ticketId: z.uuid(),
  quotedCost: optionalMoney,
  ...passFields,
});
export type SendToVendorInput = z.infer<typeof sendToVendorSchema>;

/** The cost is needed only when the asset was at a vendor for repair. */
export const gatePassReturnSchema = z.object({ cost: optionalMoney });
export type GatePassReturnInput = z.infer<typeof gatePassReturnSchema>;

export const GATE_PASS_STATUSES = ['OUTSIDE', 'LATE', 'RETURNED'] as const;
export type GatePassStatus = (typeof GATE_PASS_STATUSES)[number];

export const gatePassQuerySchema = listQuerySchema.extend({
  /** OUTSIDE includes the late ones. */
  status: z.enum(GATE_PASS_STATUSES).optional(),
});
export type GatePassQuery = z.infer<typeof gatePassQuerySchema>;

export interface GatePassRow {
  id: string;
  gatePassNo: string;
  status: GatePassStatus;
  asset: { assetCode: string; name: string; model: string | null; serialNo: string | null };
  itemNote: string | null;
  supplier: string;
  reason: string;
  ticketNo: string | null;
  carriedBy: string;
  createdBy: string;
  returnBy: string;
  outAt: string;
  returnedAt: string | null;
  isRepair: boolean;
  quotedCost: string | null;
}

export interface GatePassList extends Page<GatePassRow> {
  counts: Record<GatePassStatus, number>;
}

// ---------------------------------------------------------------- Vendor repair

/** "Came back" means the same problem on the same asset within this many days. */
export const CAME_BACK_DAYS = 90;

export interface VendorSummary {
  id: string;
  name: string;
  jobs: number;
  returned: number;
  /** Null while nothing is back yet. */
  averageDays: number | null;
  totalCost: string;
  costPerJob: string | null;
  cameBack: number;
}

export interface VendorJob {
  id: string;
  gatePassNo: string;
  ticketNo: string;
  asset: { assetCode: string; name: string };
  problem: { name: string; nameBn: string | null };
  sentAt: string;
  /** Null while it is still at the vendor. */
  returnedAt: string | null;
  days: number;
  cost: string | null;
  cameBack: boolean;
}

export interface VendorOverview {
  year: number;
  outside: GatePassRow[];
  jobs: number;
  totalCost: string;
  vendors: VendorSummary[];
}

export const vendorYearSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

/** A ticket whose asset can go to a vendor now. */
export interface VendorTicketOption {
  id: string;
  ticketNo: string;
  asset: { assetCode: string; name: string };
  problem: { name: string; nameBn: string | null };
}

/** Small numbers next to the menu. Zero for what the user may not see. */
export interface AlertCounts {
  lowStock: number;
  lateGatePasses: number;
  /** Waiting for this user to decide or to receive. */
  transfers: number;
  /** Standby assets that should be back. */
  dueStandby: number;
  scraps: number;
  /** Warranties and yearly contracts that end soon. */
  expiring: number;
  /** Requests this user must decide or hand out. */
  requisitions: number;
  /** Assets given for some days that should be back. */
  dueLoans: number;
  /** Software licenses that ended or end soon. */
  licenses: number;
}
