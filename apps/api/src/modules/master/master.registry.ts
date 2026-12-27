import type { MasterResource, MasterRow } from '@ams/shared';
import { AppException } from '../../common/app-exception.js';
import type { Tx } from '../../database/database.service.js';
import { nextCode } from './code-counter.js';

interface MasterDefinition {
  model:
    | 'department'
    | 'branch'
    | 'location'
    | 'employee'
    | 'supplier'
    | 'category'
    | 'problemType'
    | 'part';
  /** Text columns the search box looks in. */
  search: string[];
  /** Related names shown in the list. */
  include?: Record<string, { select: { name: true } }>;
  /** Columns a select box needs. */
  option: string[];
  /** Values the server adds to a new record. */
  onCreate?: (tx: Tx, companyId: string) => Promise<Record<string, unknown>>;
  /** Throws when the record can not be switched off yet. */
  onSwitchOff?: (tx: Tx, companyId: string, id: string) => Promise<void>;
}

const name = { select: { name: true } } as const;

export const MASTER_REGISTRY: Record<MasterResource, MasterDefinition> = {
  departments: { model: 'department', search: ['code', 'name'], option: ['code'] },
  branches: { model: 'branch', search: ['code', 'name'], option: ['code'] },
  locations: {
    model: 'location',
    search: ['name'],
    include: { branch: name, department: name },
    option: ['branchId', 'departmentId'],
  },
  employees: {
    model: 'employee',
    search: ['employeeNo', 'name', 'phone', 'designation'],
    include: { department: name },
    option: ['employeeNo', 'departmentId'],
    // FR-26: first the clearance, then the goodbye.
    onSwitchOff: async (tx, companyId, employeeId) => {
      const assets = await tx.asset.count({
        where: { companyId, employeeId, status: { not: 'SCRAPPED' } },
      });
      if (assets > 0) throw new AppException('EMPLOYEE_HAS_ASSETS');
    },
  },
  suppliers: {
    model: 'supplier',
    search: ['name', 'contactPerson', 'phone'],
    option: ['isVendor'],
  },
  categories: {
    model: 'category',
    search: ['codePrefix', 'name', 'nameBn'],
    option: ['codePrefix', 'nameBn'],
  },
  'problem-types': {
    model: 'problemType',
    search: ['name', 'nameBn'],
    include: { category: name },
    option: ['nameBn', 'categoryId', 'isOther'],
  },
  parts: {
    model: 'part',
    search: ['partNo', 'name', 'nameBn'],
    option: ['nameBn', 'unit'],
    onCreate: async (tx, companyId) => ({ partNo: await nextCode(tx, companyId, 'PT') }),
  },
};

/** The few calls all master tables share. */
export interface MasterDelegate {
  findMany(args: object): Promise<MasterRow[]>;
  count(args: object): Promise<number>;
  findUnique(args: object): Promise<MasterRow | null>;
  create(args: object): Promise<MasterRow>;
  update(args: object): Promise<MasterRow>;
}

// Prisma gives every model its own type, which one shared service can not use.
// The input is already checked by the schema of the resource.
export const masterDelegate = (tx: Tx, resource: MasterResource) =>
  tx[MASTER_REGISTRY[resource].model] as unknown as MasterDelegate;
