import { z } from 'zod';
import {
  listQuerySchema,
  optionalDate,
  optionalId,
  optionalMoney,
  optionalText,
  requiredText,
} from './fields.js';

export const ASSET_STATUSES = [
  'ACTIVE',
  'IN_STOCK',
  'UNDER_REPAIR',
  'DAMAGED',
  'LOST',
  'SCRAPPED',
] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

/** Which color a status has, on every screen. */
export const ASSET_STATUS_TONES = {
  ACTIVE: 'good',
  IN_STOCK: 'neutral',
  UNDER_REPAIR: 'warn',
  DAMAGED: 'warn',
  LOST: 'warn',
  SCRAPPED: 'neutral',
} as const satisfies Record<AssetStatus, string>;

/** The rest follows from other work: a repair ticket or an approved scrap. */
export const EDITABLE_ASSET_STATUSES = ['ACTIVE', 'IN_STOCK', 'DAMAGED', 'LOST'] as const;
export type EditableAssetStatus = (typeof EDITABLE_ASSET_STATUSES)[number];

export const isEditableStatus = (status: AssetStatus): status is EditableAssetStatus =>
  EDITABLE_ASSET_STATUSES.some((item) => item === status);

export const assetSchema = z
  .object({
    name: requiredText(150),
    categoryId: z.uuid(),
    brand: optionalText(100),
    model: optionalText(100),
    serialNo: optionalText(100),
    parentAssetId: optionalId,
    purchaseDate: optionalDate,
    purchasePrice: optionalMoney,
    supplierId: optionalId,
    warrantyEnd: optionalDate,
    /** Yearly maintenance contract. */
    amcEnd: optionalDate,
    amcSupplierId: optionalId,
    branchId: z.uuid(),
    departmentId: z.uuid(),
    locationId: optionalId,
    /** Empty with status ACTIVE means the whole department uses it. */
    employeeId: optionalId,
    status: z.enum(EDITABLE_ASSET_STATUSES).default('IN_STOCK'),
  })
  .refine((asset) => !(asset.employeeId && asset.status === 'IN_STOCK'), {
    path: ['status'],
    message: 'an asset with a user is not in stock',
  })
  .refine(
    ({ purchaseDate, warrantyEnd }) => !purchaseDate || !warrantyEnd || warrantyEnd >= purchaseDate,
    { path: ['warrantyEnd'], message: 'before the purchase date' },
  );
export type AssetInput = z.infer<typeof assetSchema>;

export const assetQuerySchema = listQuerySchema.extend({
  departmentId: z.uuid().optional(),
  /** Several, separated by commas. */
  status: z
    .string()
    .transform((value) => value.split(','))
    .pipe(z.array(z.enum(ASSET_STATUSES)))
    .optional(),
  /** Exact asset codes, separated by commas. */
  codes: z
    .string()
    .max(4000)
    .transform((value) => value.split(',').filter(Boolean))
    .optional(),
});
export type AssetQuery = z.infer<typeof assetQuerySchema>;

interface NamedRef {
  id: string;
  name: string;
}

export interface AssetRow {
  id: string;
  assetCode: string;
  name: string;
  brand: string | null;
  model: string | null;
  status: AssetStatus;
  department: NamedRef;
  location: NamedRef | null;
  employee: NamedRef | null;
  purchasePrice: string | null;
  warrantyEnd: string | null;
}

export interface AssetList {
  items: AssetRow[];
  total: number;
  /** For the chosen search and department, whatever status is chosen. */
  statusCounts: Record<AssetStatus, number>;
  departmentCount: number;
}

export const ASSET_DOCUMENT_TYPES = ['PHOTO', 'INVOICE', 'OTHER'] as const;
export type AssetDocumentType = (typeof ASSET_DOCUMENT_TYPES)[number];

export const documentTypeSchema = z.object({ type: z.enum(ASSET_DOCUMENT_TYPES) });

/** What the server accepts. It checks the content of the file, not only this type. */
export const DOCUMENT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;
export const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024;

export interface AssetDocumentRow {
  id: string;
  type: AssetDocumentType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

/** Who had the asset and where. endedAt is null for now. */
export interface AssetAssignmentRow {
  id: string;
  department: NamedRef;
  location: NamedRef | null;
  employee: NamedRef | null;
  startedAt: string;
  endedAt: string | null;
}

interface AssetLink {
  assetCode: string;
  name: string;
}

export interface AssetDetail extends AssetRow {
  serialNo: string | null;
  amcEnd: string | null;
  amcSupplier: NamedRef | null;
  /** Null when the price, the purchase date or the rate of the category is not known. */
  currentValue: string | null;
  depreciationRate: string | null;
  /** Day of the next servicing. */
  nextServiceOn: string | null;
  purchaseDate: string | null;
  createdAt: string;
  category: NamedRef & { nameBn: string | null };
  branch: NamedRef;
  supplier: NamedRef | null;
  parent: (AssetLink & { id: string }) | null;
  children: AssetLink[];
  documents: AssetDocumentRow[];
  assignments: AssetAssignmentRow[];
}

/** Columns of the Excel file, in this order. */
export const IMPORT_COLUMNS = {
  category: 'Category',
  name: 'Asset name',
  brand: 'Brand',
  model: 'Model',
  serialNo: 'Serial number',
  purchaseDate: 'Purchase date',
  purchasePrice: 'Price',
  supplier: 'Supplier',
  warrantyEnd: 'Warranty ends',
  branch: 'Branch',
  department: 'Department',
  location: 'Location',
  employeeNo: 'Employee ID',
  status: 'Status',
  parentCode: 'Part of (asset code)',
} as const;
export type ImportColumn = keyof typeof IMPORT_COLUMNS;

export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** REQUIRED: empty. INVALID: wrong kind of value. UNKNOWN: not in Setup. DUPLICATE: serial number exists. */
export type ImportProblem = 'REQUIRED' | 'INVALID' | 'UNKNOWN' | 'DUPLICATE';

export interface ImportRowError {
  /** Row number as Excel shows it. */
  row: number;
  column: ImportColumn;
  problem: ImportProblem;
  value: string;
}

export interface ImportResult {
  /** Rows without an error. */
  goodRows: number;
  badRows: number;
  errors: ImportRowError[];
  /** Codes of the created assets. Empty while only checking. */
  createdCodes: string[];
}

export const STICKER_SIZES = {
  '60x28': { width: 60, height: 28 },
  '50x25': { width: 50, height: 25 },
  '80x40': { width: 80, height: 40 },
} as const;
export type StickerSize = keyof typeof STICKER_SIZES;
export const STICKER_MATERIALS = ['POLYESTER', 'PAPER'] as const;

export const stickerPrintSchema = z.object({
  kind: z.enum(['QR', 'BARCODE']),
  size: z.enum(Object.keys(STICKER_SIZES) as [StickerSize, ...StickerSize[]]),
  material: z.enum(STICKER_MATERIALS),
  codes: z.array(z.string().max(30)).min(1).max(500),
});
export type StickerPrint = z.infer<typeof stickerPrintSchema>;
