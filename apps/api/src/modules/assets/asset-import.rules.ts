import {
  assetSchema,
  EDITABLE_ASSET_STATUSES,
  type AssetInput,
  type EditableAssetStatus,
  type ImportColumn,
  type ImportProblem,
  type SessionUser,
} from '@ams/shared';
import type { Tx } from '../../database/database.service.js';
import { assetScope, departmentIdsOf } from './asset-scope.js';

export const REQUIRED_COLUMNS: readonly ImportColumn[] = [
  'category',
  'name',
  'branch',
  'department',
];
export const STATUS_NAMES: Record<EditableAssetStatus, string> = {
  ACTIVE: 'Active',
  IN_STOCK: 'In stock',
  DAMAGED: 'Damaged',
  LOST: 'Lost',
};

export type ImportValues = Record<ImportColumn, unknown>;

/** What people type, to the id it means. */
type Lookup = Map<string, string>;

interface Lookups {
  categories: Lookup;
  suppliers: Lookup;
  branches: Lookup;
  departments: Lookup;
  /** Key: branch id and name, because two branches can both have a "Store". */
  locations: Lookup;
  employees: Lookup;
  parents: Lookup;
  serials: Set<string>;
  /** Category id to code prefix. */
  prefixes: Map<string, string>;
}

/** Spaces and capital letters do not matter in a typed name. */
export const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

export const toText = (value: unknown): string =>
  value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '').trim();

/** Accepts a real Excel date, 2026-12-22 and 22/12/2026. Null when it is none of them. */
export function toDay(value: unknown): string | null {
  const text = toText(value);
  const [, day, month, year] = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text) ?? [];
  const iso = year ? `${year}-${month!.padStart(2, '0')}-${day!.padStart(2, '0')}` : text;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  // 31 February would silently become 3 March.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

export async function loadLookups(tx: Tx, user: SessionUser): Promise<Lookups> {
  const companyId = user.company.id;
  const where = { companyId, isActive: true };
  const categories = await tx.category.findMany({ where });
  const branches = await tx.branch.findMany({ where });
  const departments = await tx.department.findMany({ where });
  const locations = await tx.location.findMany({ where });
  const suppliers = await tx.supplier.findMany({ where });
  const employees = await tx.employee.findMany({ where });
  const parents = await tx.asset.findMany({
    where: { AND: [await assetScope(tx, user), { parentAssetId: null }] },
    select: { id: true, assetCode: true },
  });
  const serials = await tx.asset.findMany({
    where: { companyId, serialNo: { not: null } },
    select: { serialNo: true },
  });
  // Same rule as the form: nobody adds an asset to a department they can not see.
  const { dataScope } = user.role;
  const allowed = dataScope === 'DEPARTMENT' ? await departmentIdsOf(tx, user) : [];

  const index = <T extends { id: string }>(rows: T[], keysOf: (row: T) => string[]): Lookup =>
    new Map(rows.flatMap((row) => keysOf(row).map((key) => [normalize(key), row.id] as const)));
  return {
    categories: index(categories, (row) => [row.name, row.codePrefix]),
    suppliers: index(suppliers, (row) => [row.name]),
    branches: index(branches, (row) => [row.name, row.code]),
    departments: index(
      departments.filter(({ id }) => dataScope === 'ALL' || allowed.includes(id)),
      (row) => [row.name, row.code],
    ),
    locations: index(locations, (row) => [`${row.branchId} ${row.name}`]),
    employees: index(employees, (row) => [row.employeeNo]),
    parents: index(parents, (row) => [row.assetCode]),
    serials: new Set(serials.map((row) => normalize(row.serialNo!))),
    prefixes: new Map(categories.map((row) => [row.id, row.codePrefix])),
  };
}

/** Fields of assetSchema that have another name in the Excel file. */
const COLUMN_OF_FIELD: Partial<Record<keyof AssetInput, ImportColumn>> = {
  categoryId: 'category',
  supplierId: 'supplier',
  branchId: 'branch',
  departmentId: 'department',
  locationId: 'location',
  employeeId: 'employeeNo',
  parentAssetId: 'parentCode',
};

/** The checked asset, or null after every problem of the row was reported. */
export function checkImportRow(
  values: ImportValues,
  lookups: Lookups,
  report: (column: ImportColumn, problem: ImportProblem) => void,
): AssetInput | null {
  const wrong = new Set<ImportColumn>();
  const fail = (column: ImportColumn, problem: ImportProblem) => {
    if (wrong.has(column)) return;
    wrong.add(column);
    report(column, problem);
  };
  const text = (column: ImportColumn) => toText(values[column]);
  const find = (column: ImportColumn, map: Lookup, keyPrefix = '') => {
    if (!text(column)) return null;
    const id = map.get(normalize(keyPrefix + text(column))) ?? null;
    if (!id) fail(column, 'UNKNOWN');
    return id;
  };
  const day = (column: ImportColumn) => {
    if (!text(column)) return null;
    const result = toDay(values[column]);
    if (!result) fail(column, 'INVALID');
    return result;
  };

  for (const column of REQUIRED_COLUMNS) if (!text(column)) fail(column, 'REQUIRED');

  const serial = normalize(text('serialNo'));
  if (serial && lookups.serials.has(serial)) fail('serialNo', 'DUPLICATE');

  const branchId = find('branch', lookups.branches);
  const employeeId = find('employeeNo', lookups.employees);
  const typedStatus = normalize(text('status'));
  const status = typedStatus
    ? EDITABLE_ASSET_STATUSES.find((key) => normalize(STATUS_NAMES[key]) === typedStatus)
    : text('employeeNo')
      ? 'ACTIVE'
      : 'IN_STOCK';

  const result = assetSchema.safeParse({
    name: text('name'),
    categoryId: find('category', lookups.categories),
    brand: text('brand'),
    model: text('model'),
    serialNo: text('serialNo'),
    purchaseDate: day('purchaseDate'),
    // A price typed as text often has commas: 1,58,400.
    purchasePrice: text('purchasePrice').replace(/[,৳\s]/g, ''),
    supplierId: find('supplier', lookups.suppliers),
    warrantyEnd: day('warrantyEnd'),
    branchId,
    departmentId: find('department', lookups.departments),
    // Without its branch a location can not be found, and the branch is already reported.
    locationId: branchId && find('location', lookups.locations, `${branchId} `),
    employeeId,
    // An empty value would silently become the default.
    status: status ?? 'UNKNOWN',
    parentAssetId: find('parentCode', lookups.parents),
  });
  for (const { path } of result.error?.issues ?? []) {
    const field = path[0] as keyof AssetInput;
    fail(COLUMN_OF_FIELD[field] ?? (field as ImportColumn), 'INVALID');
  }
  if (wrong.size > 0 || !result.success) return null;
  // The next rows of the same file must not repeat it either.
  if (serial) lookups.serials.add(serial);
  return result.data;
}
