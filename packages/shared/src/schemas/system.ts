import { z } from 'zod';
import { listQuerySchema } from './fields.js';

export const auditQuerySchema = listQuerySchema.omit({ search: true }).extend({
  userId: z.uuid().optional(),
  entity: z.string().max(40).optional(),
  entityId: z.string().max(60).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
export type AuditQuery = z.infer<typeof auditQuerySchema>;

/** Kinds of records the audit log can be filtered by. */
export const AUDIT_ENTITIES = [
  'asset',
  'service-report',
  'gate-pass',
  'transfer',
  'loan',
  'scrap',
  'maintenance-schedule',
  'physical-audit',
  'requisition',
  'license',
  'user',
  'role',
  'settings',
  'budgets',
  'departments',
  'branches',
  'locations',
  'employees',
  'suppliers',
  'categories',
  'problem-types',
  'parts',
] as const;

export interface AuditChange {
  field: string;
  /** Names instead of ids where the record still exists. */
  before: string | null;
  after: string | null;
}

export interface AuditRow {
  id: string;
  action: string;
  entity: string;
  /** Name or code of the record. */
  label: string | null;
  user: string | null;
  ipAddress: string | null;
  createdAt: string;
  changes: AuditChange[];
}

export interface BackupRow {
  id: string;
  status: 'RUNNING' | 'SUCCESS' | 'FAILED';
  sizeBytes: number | null;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface BackupOverview {
  items: BackupRow[];
  /** True when the last good backup is too old or missing. */
  isLate: boolean;
}
