import { z } from 'zod';
import { listQuerySchema, optionalId, requiredText, type Page } from './fields.js';

/** FR-33: which assets should be there. Empty means all. */
export const physicalAuditSchema = z.object({
  title: requiredText(150),
  branchId: optionalId,
  departmentId: optionalId,
  locationId: optionalId,
  categoryId: optionalId,
});
export type PhysicalAuditInput = z.infer<typeof physicalAuditSchema>;

export const PHYSICAL_AUDIT_STATUSES = ['OPEN', 'CLOSED', 'CANCELLED'] as const;
export type PhysicalAuditStatus = (typeof PHYSICAL_AUDIT_STATUSES)[number];

export const AUDIT_RESULTS = ['FOUND', 'WRONG_PLACE', 'MISSING'] as const;
export type AuditResult = (typeof AUDIT_RESULTS)[number];
/** WAITING: not scanned yet. When the audit closes these become MISSING. */
export const AUDIT_ITEM_FILTERS = ['WAITING', ...AUDIT_RESULTS] as const;
export type AuditItemFilter = (typeof AUDIT_ITEM_FILTERS)[number];

export const physicalAuditQuerySchema = listQuerySchema.extend({
  status: z.enum(PHYSICAL_AUDIT_STATUSES).optional(),
});
export type PhysicalAuditQuery = z.infer<typeof physicalAuditQuerySchema>;

export const auditItemQuerySchema = listQuerySchema.extend({
  result: z.enum(AUDIT_ITEM_FILTERS).optional(),
});
export type AuditItemQuery = z.infer<typeof auditItemQuerySchema>;

/** The sticker holds the address of the asset. Somebody may also type only the code. */
export function assetCodeOf(scanned: string): string {
  const last = scanned.trim().split(/[?#]/)[0]!.split('/').filter(Boolean).pop() ?? '';
  try {
    return decodeURIComponent(last).trim().toUpperCase();
  } catch {
    return last.toUpperCase();
  }
}

export const auditScanSchema = z.object({
  code: z.string().max(500).transform(assetCodeOf).pipe(z.string().min(1).max(30)),
  /** Where the person stands. Without it every asset counts as in its place. */
  departmentId: optionalId,
  locationId: optionalId,
  /** From a phone that had no internet at that moment. Without it: now. */
  scannedAt: z.iso.datetime().optional(),
});
export type AuditScanInput = z.infer<typeof auditScanSchema>;

export interface AuditItemRow {
  id: string;
  asset: { assetCode: string; name: string };
  /** False: the audit did not expect it here. */
  isExpected: boolean;
  /** Null while it is not scanned. */
  result: AuditResult | null;
  /** Where it should be, as "Dyeing, Floor 2". */
  place: string;
  user: string | null;
  foundAt: string | null;
  /** It was outside with this gate pass when the audit closed. */
  gatePassNo: string | null;
  scannedBy: string | null;
  scannedAt: string | null;
}

export interface PhysicalAuditRow {
  id: string;
  auditNo: string;
  title: string;
  status: PhysicalAuditStatus;
  branch: string | null;
  department: { id: string; name: string } | null;
  location: { id: string; name: string } | null;
  category: { name: string; nameBn: string | null } | null;
  createdBy: string;
  createdAt: string;
  closedBy: string | null;
  closedAt: string | null;
  counts: Record<AuditItemFilter, number>;
}
export type PhysicalAuditList = Page<PhysicalAuditRow>;
export type AuditItemList = Page<AuditItemRow>;
