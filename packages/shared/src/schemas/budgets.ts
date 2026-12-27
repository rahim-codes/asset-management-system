import { z } from 'zod';
import { optionalMoney } from './fields.js';

export const budgetYearSchema = z.coerce.number().int().min(2000).max(2100);

export const budgetsSchema = z.object({
  items: z
    .array(z.object({ departmentId: z.uuid(), amount: optionalMoney }))
    .max(500)
    .refine(
      (items) => new Set(items.map((item) => item.departmentId)).size === items.length,
      'a department twice',
    ),
});
export type BudgetsInput = z.infer<typeof budgetsSchema>;

export interface BudgetRow {
  departmentId: string;
  department: string;
  /** Null when nothing was decided. */
  amount: string | null;
  /** Finished repairs of the year until now. */
  spent: string;
}

export interface BudgetYear {
  /** The calendar year in which it starts. */
  year: number;
  from: string;
  to: string;
  items: BudgetRow[];
}

/** First and last day of a budget year. 2026 with July is 2026-07-01 to 2027-06-30. */
export function budgetPeriod(year: number, startMonth: number): { from: string; to: string } {
  const day = (date: Date) => date.toISOString().slice(0, 10);
  return {
    from: day(new Date(Date.UTC(year, startMonth - 1, 1))),
    to: day(new Date(Date.UTC(year + 1, startMonth - 1, 0))),
  };
}

/** The budget year of a day such as 2026-12-27. */
export function budgetYearOf(day: string, startMonth: number): number {
  const [year, month] = day.split('-').map(Number) as [number, number];
  return month >= startMonth ? year : year - 1;
}
