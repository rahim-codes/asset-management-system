import { adviceOf, adviseReplacement, type Advice, type CompanySettings } from '@ams/shared';
import type { Tx } from '../../database/database.service.js';
import { Prisma } from '../../generated/prisma/client.js';

export const ZERO = new Prisma.Decimal(0);
export const sumOf = <T>(rows: T[], pick: (row: T) => Prisma.Decimal | null) =>
  rows.reduce((sum, row) => sum.plus(pick(row) ?? ZERO), ZERO);

export interface AssetCost {
  repairs: number;
  repairsLastYear: number;
  cost: Prisma.Decimal;
}

/** All finished repairs of each asset until now, as on the page of the asset. */
export async function costByAsset(
  tx: Tx,
  companyId: string,
  asset: Prisma.AssetWhereInput,
): Promise<Map<string, AssetCost>> {
  const reports = await tx.serviceReport.findMany({
    where: { companyId, finishedAt: { not: null }, ticket: { asset } },
    select: {
      totalCost: true,
      finishedAt: true,
      ticket: { select: { assetId: true, problemType: { select: { isService: true } } } },
    },
  });
  const yearAgo = new Date();
  yearAgo.setFullYear(yearAgo.getFullYear() - 1);
  return new Map(
    [...Map.groupBy(reports, ({ ticket }) => ticket.assetId)].map(([assetId, rows]) => [
      assetId,
      {
        repairs: rows.length,
        repairsLastYear: rows.filter(
          ({ finishedAt, ticket }) => finishedAt! >= yearAgo && !ticket.problemType.isService,
        ).length,
        cost: sumOf(rows, ({ totalCost }) => totalCost),
      },
    ]),
  );
}

export function adviceFor(
  price: Prisma.Decimal | null,
  { cost, repairsLastYear }: AssetCost,
  settings: CompanySettings,
): { costPercent: number | null; advice: Advice } {
  const advice = adviseReplacement(
    price?.toNumber() ?? null,
    cost.toNumber(),
    repairsLastYear,
    settings,
  );
  return { costPercent: advice.costPercent, advice: adviceOf(advice, repairsLastYear) };
}
