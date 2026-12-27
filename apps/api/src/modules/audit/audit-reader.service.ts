import type { AuditChange, AuditQuery, AuditRow, Page } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { endOfDay, startOfDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { AuditLog } from '../../generated/prisma/client.js';

type Json = Record<string, unknown>;
type Names = Map<string, string>;

/** Say nothing to a person. */
const HIDDEN_FIELDS = new Set(['id', 'companyId', 'createdAt', 'updatedAt']);

/** Columns that hold the id of another record, and where to find its name. */
const REFERENCES = {
  departmentId: 'department',
  departmentIds: 'department',
  branchId: 'branch',
  locationId: 'location',
  employeeId: 'employee',
  supplierId: 'supplier',
  categoryId: 'category',
  roleId: 'role',
} as const;
type NamedModel = (typeof REFERENCES)[keyof typeof REFERENCES];

const isReference = (field: string): field is keyof typeof REFERENCES => field in REFERENCES;
const toObject = (value: unknown): Json =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
const toList = (value: unknown): unknown[] => (Array.isArray(value) ? value : [value]);

/** FR-12: who changed what and when, with names in place of ids. */
@Injectable()
export class AuditReaderService {
  constructor(private readonly db: DatabaseService) {}

  list(companyId: string, query: AuditQuery): Promise<Page<AuditRow>> {
    const where = {
      companyId,
      userId: query.userId,
      entity: query.entity,
      entityId: query.entityId,
      createdAt: {
        gte: query.from && startOfDay(query.from),
        lte: query.to && endOfDay(query.to),
      },
    };
    return this.db.forCompany(companyId, async (tx) => {
      const logs = await tx.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      const names = await this.loadNames(tx, companyId, logs);
      return {
        items: logs.map((log) => this.toRow(log, names)),
        total: await tx.auditLog.count({ where }),
      };
    });
  }

  private toRow(log: AuditLog, names: Names): AuditRow {
    const before = toObject(log.before);
    const after = toObject(log.after);
    return {
      id: log.id,
      action: log.action,
      entity: log.entity,
      label: this.labelOf(log, { ...before, ...after }, names),
      user: (log.userId && names.get(log.userId)) ?? null,
      ipAddress: log.ipAddress,
      createdAt: log.createdAt.toISOString(),
      changes: this.compare(before, after, names),
    };
  }

  private labelOf(log: AuditLog, record: Json, names: Names): string | null {
    const known = [record.assetCode, record.name].filter((value) => typeof value === 'string');
    if (known.length > 0) return known.join(', ');
    return (log.entityId && names.get(log.entityId)) ?? null;
  }

  private compare(before: Json, after: Json, names: Names): AuditChange[] {
    const show = (field: string, value: unknown): string | null => {
      if (value === null || value === undefined || value === '') return null;
      if (isReference(field)) {
        return toList(value)
          .map((id) => names.get(String(id)) ?? String(id))
          .join(', ');
      }
      if (field === 'parentAssetId') return names.get(String(value)) ?? String(value);
      if (Array.isArray(value) && value.every((item) => typeof item !== 'object')) {
        return value.join(', ');
      }
      return typeof value === 'object' ? JSON.stringify(value) : String(value);
    };
    return [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter((field) => !HIDDEN_FIELDS.has(field))
      .map((field) => ({
        field,
        before: show(field, before[field]),
        after: show(field, after[field]),
      }))
      .filter((change) => change.before !== change.after);
  }

  /** One query for each kind of record, however many log lines there are. */
  private async loadNames(tx: Tx, companyId: string, logs: AuditLog[]): Promise<Names> {
    const ids: Record<NamedModel | 'user' | 'asset', Set<string>> = {
      department: new Set(),
      branch: new Set(),
      location: new Set(),
      employee: new Set(),
      supplier: new Set(),
      category: new Set(),
      role: new Set(),
      user: new Set(),
      asset: new Set(),
    };
    for (const log of logs) {
      if (log.userId) ids.user.add(log.userId);
      if (log.entityId && (log.entity === 'asset' || log.entity === 'user')) {
        ids[log.entity].add(log.entityId);
      }
      for (const record of [toObject(log.before), toObject(log.after)]) {
        if (typeof record.parentAssetId === 'string') ids.asset.add(record.parentAssetId);
        for (const [field, value] of Object.entries(record)) {
          if (!isReference(field)) continue;
          for (const id of toList(value))
            if (typeof id === 'string') ids[REFERENCES[field]].add(id);
        }
      }
    }

    const names: Names = new Map();
    const args = (model: keyof typeof ids) => ({
      where: { companyId, id: { in: [...ids[model]] } },
    });
    const select = { id: true, name: true } as const;
    const rows = [
      ...(await tx.department.findMany({ ...args('department'), select })),
      ...(await tx.branch.findMany({ ...args('branch'), select })),
      ...(await tx.location.findMany({ ...args('location'), select })),
      ...(await tx.employee.findMany({ ...args('employee'), select })),
      ...(await tx.supplier.findMany({ ...args('supplier'), select })),
      ...(await tx.category.findMany({ ...args('category'), select })),
      ...(await tx.role.findMany({ ...args('role'), select })),
      ...(await tx.user.findMany({ ...args('user'), select })),
    ];
    for (const { id, name } of rows) names.set(id, name);
    const assets = await tx.asset.findMany({
      ...args('asset'),
      select: { ...select, assetCode: true },
    });
    for (const { id, assetCode, name } of assets) names.set(id, `${assetCode}, ${name}`);
    return names;
  }
}
