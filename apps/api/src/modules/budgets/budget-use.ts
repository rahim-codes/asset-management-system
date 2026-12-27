import { budgetPeriod, budgetYearOf } from '@ams/shared';
import { endOfDay, startOfDay } from '../../common/day.js';
import type { Tx } from '../../database/database.service.js';
import { Prisma } from '../../generated/prisma/client.js';

const ZERO = new Prisma.Decimal(0);

export interface DepartmentUse {
  id: string;
  name: string;
  /** Null when nothing was decided. */
  budget: Prisma.Decimal | null;
  spent: Prisma.Decimal;
}

interface Period {
  startMonth: number;
  /** The budget year of this day, and the cost until the end of it. */
  day: string;
}

/**
 * FR-40: the budget of each department next to its finished repairs. Departments without a budget
 * and without a cost are left out unless `keepEmpty` is set.
 */
export async function budgetUse(
  tx: Tx,
  companyId: string,
  { startMonth, day }: Period,
  tickets: Prisma.TicketWhereInput,
  departments: Prisma.DepartmentWhereInput = {},
  keepEmpty = false,
): Promise<DepartmentUse[]> {
  const year = budgetYearOf(day, startMonth);
  const { from } = budgetPeriod(year, startMonth);
  const rows = await tx.department.findMany({
    where: { AND: [{ companyId }, departments] },
    select: {
      id: true,
      name: true,
      isActive: true,
      budgets: { where: { year }, select: { amount: true } },
    },
    orderBy: { name: 'asc' },
  });
  const reports = await tx.serviceReport.findMany({
    where: {
      companyId,
      finishedAt: { gte: startOfDay(from), lte: endOfDay(day) },
      ticket: tickets,
    },
    select: { totalCost: true, ticket: { select: { departmentId: true } } },
  });
  const spent = new Map<string, Prisma.Decimal>();
  for (const { totalCost, ticket } of reports) {
    spent.set(ticket.departmentId, totalCost.plus(spent.get(ticket.departmentId) ?? ZERO));
  }
  return rows
    .map(({ id, name, isActive, budgets }) => ({
      id,
      name,
      isActive,
      budget: budgets[0]?.amount ?? null,
      spent: spent.get(id) ?? ZERO,
    }))
    .filter((row) => row.budget !== null || row.spent.gt(0) || (keepEmpty && row.isActive))
    .map(({ id, name, budget, spent: cost }) => ({ id, name, budget, spent: cost }));
}

/** Whole percent of the budget that is gone. Null without a budget. */
export const usedPercent = ({ budget, spent }: DepartmentUse): number | null =>
  budget?.gt(0) ? spent.div(budget).times(100).round().toNumber() : null;
