import type { AssetDetail, AssetRow } from '@ams/shared';
import { currentValueOf } from '../../common/depreciation.js';
import type { Prisma } from '../../generated/prisma/client.js';

const ref = { select: { id: true, name: true } } as const;

export const ASSET_ROW_INCLUDE = {
  department: ref,
  location: ref,
  employee: ref,
} satisfies Prisma.AssetInclude;

export const ASSET_DETAIL_INCLUDE = {
  ...ASSET_ROW_INCLUDE,
  branch: ref,
  supplier: ref,
  amcSupplier: ref,
  schedules: {
    where: { isActive: true },
    select: { nextOn: true },
    orderBy: { nextOn: 'asc' },
    take: 1,
  },
  category: { select: { id: true, name: true, nameBn: true, depreciationRate: true } },
  parent: { select: { id: true, assetCode: true, name: true } },
  children: { select: { assetCode: true, name: true }, orderBy: { assetCode: 'asc' } },
  documents: { orderBy: { createdAt: 'desc' } },
  assignments: {
    include: { department: ref, location: ref, employee: ref },
    orderBy: { startedAt: 'desc' },
  },
} satisfies Prisma.AssetInclude;

type RowSource = Prisma.AssetGetPayload<{ include: typeof ASSET_ROW_INCLUDE }>;
type DetailSource = Prisma.AssetGetPayload<{ include: typeof ASSET_DETAIL_INCLUDE }>;

/** DATE columns have no time zone, so only the day goes out. */
const toDay = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

export const toAssetRow = (asset: RowSource): AssetRow => ({
  id: asset.id,
  assetCode: asset.assetCode,
  name: asset.name,
  brand: asset.brand,
  model: asset.model,
  status: asset.status,
  department: asset.department,
  location: asset.location,
  employee: asset.employee,
  purchasePrice: asset.purchasePrice?.toString() ?? null,
  warrantyEnd: toDay(asset.warrantyEnd),
});

export const toAssetDetail = (asset: DetailSource): AssetDetail => ({
  ...toAssetRow(asset),
  serialNo: asset.serialNo,
  amcEnd: toDay(asset.amcEnd),
  amcSupplier: asset.amcSupplier,
  currentValue: currentValueOf(asset)?.toString() ?? null,
  depreciationRate: asset.category.depreciationRate?.toString() ?? null,
  nextServiceOn: toDay(asset.schedules[0]?.nextOn ?? null),
  purchaseDate: toDay(asset.purchaseDate),
  createdAt: asset.createdAt.toISOString(),
  category: {
    id: asset.category.id,
    name: asset.category.name,
    nameBn: asset.category.nameBn,
  },
  branch: asset.branch,
  supplier: asset.supplier,
  parent: asset.parent,
  children: asset.children,
  documents: asset.documents.map(({ id, type, fileName, mimeType, sizeBytes, createdAt }) => ({
    id,
    type,
    fileName,
    mimeType,
    sizeBytes,
    createdAt: createdAt.toISOString(),
  })),
  assignments: asset.assignments.map(
    ({ id, department, location, employee, startedAt, endedAt }) => ({
      id,
      department,
      location,
      employee,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt?.toISOString() ?? null,
    }),
  ),
});
