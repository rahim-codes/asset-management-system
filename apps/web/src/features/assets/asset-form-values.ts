import {
  isEditableStatus,
  type AssetDetail,
  type AssetInput,
  type EditableAssetStatus,
} from '@ams/shared';

/** Choices of "Used by" that are not an employee. */
export const KEEP_IN_STOCK = 'STOCK';
export const WHOLE_DEPARTMENT = 'DEPARTMENT';

/**
 * The form asks "who uses it" and "is it working". The API wants one status.
 * Everything else has the same name in both.
 */
export type AssetFormValues = {
  [Key in Exclude<keyof AssetInput, 'status' | 'employeeId' | 'parentAssetId'>]: string;
} & {
  usedBy: string;
  condition: 'OK' | 'DAMAGED' | 'LOST';
};

export function toFormValues(asset: AssetDetail | null, branchId: string): AssetFormValues {
  return {
    name: asset?.name ?? '',
    categoryId: asset?.category.id ?? '',
    brand: asset?.brand ?? '',
    model: asset?.model ?? '',
    serialNo: asset?.serialNo ?? '',
    purchaseDate: asset?.purchaseDate ?? '',
    purchasePrice: asset?.purchasePrice ?? '',
    supplierId: asset?.supplier?.id ?? '',
    warrantyEnd: asset?.warrantyEnd ?? '',
    amcEnd: asset?.amcEnd ?? '',
    amcSupplierId: asset?.amcSupplier?.id ?? '',
    branchId: asset?.branch.id ?? branchId,
    departmentId: asset?.department.id ?? '',
    locationId: asset?.location?.id ?? '',
    usedBy:
      asset?.employee?.id ??
      (!asset || asset.status === 'IN_STOCK' ? KEEP_IN_STOCK : WHOLE_DEPARTMENT),
    condition: asset?.status === 'DAMAGED' || asset?.status === 'LOST' ? asset.status : 'OK',
  };
}

export function toAssetInput(
  { usedBy, condition, ...values }: AssetFormValues,
  parentAssetId: string | null,
) {
  const status: EditableAssetStatus =
    condition !== 'OK' ? condition : usedBy === KEEP_IN_STOCK ? 'IN_STOCK' : 'ACTIVE';
  return {
    ...values,
    // People type 82,000 as they write it.
    purchasePrice: values.purchasePrice.replaceAll(',', ''),
    parentAssetId,
    employeeId: usedBy === KEEP_IN_STOCK || usedBy === WHOLE_DEPARTMENT ? '' : usedBy,
    status,
  };
}

export const canChangeStatus = (asset: AssetDetail | null) =>
  !asset || isEditableStatus(asset.status);
