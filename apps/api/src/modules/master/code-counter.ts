import type { Tx } from '../../database/database.service.js';

export const formatCode = (prefix: string, value: number) =>
  `${prefix}-${String(value).padStart(5, '0')}`;

/** Next number for a prefix, for example PT-00031. Two users at once can never get the same one. */
export async function nextCode(tx: Tx, companyId: string, prefix: string): Promise<string> {
  const [code] = await nextCodes(tx, companyId, prefix, 1);
  return code!;
}

/** Several numbers in a row, for an import. */
export async function nextCodes(
  tx: Tx,
  companyId: string,
  prefix: string,
  count: number,
): Promise<string[]> {
  const { lastValue } = await tx.codeCounter.upsert({
    where: { companyId_prefix: { companyId, prefix } },
    create: { companyId, prefix, lastValue: count },
    update: { lastValue: { increment: count } },
  });
  return Array.from({ length: count }, (_, i) => formatCode(prefix, lastValue - count + 1 + i));
}
