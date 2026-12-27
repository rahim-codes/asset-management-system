import { depreciatedValue } from '@ams/shared';
import type { AssetStatus, Prisma } from '../generated/prisma/client.js';
import { dayInDhaka, toDay } from './day.js';

interface ValuedAsset {
  status: AssetStatus;
  purchasePrice: Prisma.Decimal | null;
  purchaseDate: Date | null;
  category: { depreciationRate: Prisma.Decimal | null };
}

/** FR-34: what an asset is worth today. Null when something needed for it is not known. */
export function currentValueOf(asset: ValuedAsset, today = dayInDhaka()): number | null {
  const { status, purchasePrice, purchaseDate, category } = asset;
  if (status === 'SCRAPPED') return 0;
  if (!purchasePrice || !purchaseDate || !category.depreciationRate) return null;
  return depreciatedValue(
    purchasePrice.toNumber(),
    category.depreciationRate.toNumber(),
    toDay(purchaseDate),
    today,
  );
}
