import { z } from 'zod';
import { listQuerySchema, optionalId, optionalText, requiredText, type Page } from './fields.js';

export const INTERVAL_UNITS = ['DAY', 'WEEK', 'MONTH'] as const;
export type IntervalUnit = (typeof INTERVAL_UNITS)[number];

/** FR-27: a ticket is made by itself on nextOn, and then again after every interval. */
export const scheduleSchema = z.object({
  assetId: z.uuid(),
  title: requiredText(150),
  instructions: optionalText(500),
  every: z.coerce.number().int().min(1).max(365),
  unit: z.enum(INTERVAL_UNITS),
  nextOn: z.iso.date(),
  /** Gets the ticket at once. Without one it waits on the board. */
  technicianId: optionalId,
  isActive: z.boolean().default(true),
});
export type ScheduleInput = z.infer<typeof scheduleSchema>;

export const scheduleQuerySchema = listQuerySchema.extend({
  isActive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});
export type ScheduleQuery = z.infer<typeof scheduleQuerySchema>;

export interface ScheduleRow {
  id: string;
  asset: { id: string; assetCode: string; name: string };
  department: string;
  title: string;
  instructions: string | null;
  every: number;
  unit: IntervalUnit;
  nextOn: string;
  technician: { id: string; name: string } | null;
  isActive: boolean;
  lastTicket: { ticketNo: string; createdAt: string; isDone: boolean } | null;
}
export type ScheduleList = Page<ScheduleRow>;

/** FR-28 */
export interface ExpiringRow {
  id: string;
  kind: 'WARRANTY' | 'AMC';
  assetCode: string;
  name: string;
  department: string;
  end: string;
  daysLeft: number;
  supplier: { name: string; phone: string | null } | null;
}
export interface ExpiringList {
  /** From the rules of the company. */
  days: number;
  items: ExpiringRow[];
}

const DAY = 86_400_000;
const DAYS_IN_YEAR = 365;

/** The same day of a later month. The 31st becomes the last day of a short month. */
function addMonths(day: string, count: number): string {
  const date = new Date(day);
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + count, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return target.toISOString().slice(0, 10);
}

/** The first turn after today. Turns that were missed are not made up for. */
export function nextTurn(from: string, every: number, unit: IntervalUnit, today: string): string {
  // Always counted from the first day, so the 31st does not slowly become the 28th.
  for (let turn = 1; ; turn += 1) {
    const day =
      unit === 'MONTH'
        ? addMonths(from, every * turn)
        : new Date(Date.parse(from) + every * turn * (unit === 'WEEK' ? 7 : 1) * DAY)
            .toISOString()
            .slice(0, 10);
    if (day > today) return day;
  }
}

/** FR-34: straight-line. The same amount goes every year until nothing is left. */
export function depreciatedValue(
  price: number,
  percentPerYear: number,
  purchaseDate: string,
  today: string,
): number {
  const days = Math.max(0, (Date.parse(today) - Date.parse(purchaseDate)) / DAY);
  const left = 1 - (percentPerYear / 100) * (days / DAYS_IN_YEAR);
  return Math.round(Math.max(0, price * left));
}
