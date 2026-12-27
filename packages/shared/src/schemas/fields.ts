import { z } from 'zod';

/** One way to write a number, so 01711-000000 and +880 1711 000000 are the same login. */
export const normalizePhone = (value: string) =>
  value.replace(/[\s()-]/g, '').replace(/^\+?880(?=1\d{9}$)/, '0');

export const requiredText = (max: number) => z.string().trim().min(1).max(max);

/** Forms send an empty text for a field left blank. It is saved as null. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => value || null);

export const optionalId = z
  .union([z.uuid(), z.literal('')])
  .nullable()
  .default(null)
  .transform((value) => value || null);

/** A calendar day such as 2026-12-22, without a time zone. */
export const optionalDate = z
  .union([z.literal(''), z.iso.date()])
  .nullable()
  .default(null)
  .transform((value) => value || null);

export const optionalEmail = z
  .union([z.literal(''), z.email().max(254)])
  .nullable()
  .default(null)
  .transform((value) => value?.toLowerCase() || null);

export const optionalPhone = z
  .string()
  .max(30)
  .nullable()
  .default(null)
  .transform((value) => (value ? normalizePhone(value) : null))
  .refine((value) => !value || /^\+?\d{6,15}$/.test(value), 'invalid phone');

export const shortCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{2,10}$/);

/** Text input or number, up to NUMERIC(14,2). Blank becomes null. */
export const optionalMoney = z
  .union([z.string(), z.number()])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : Number(value)))
  .refine(
    (value) =>
      value === null || (value >= 0 && value < 1e12 && Number.isInteger(+(value * 100).toFixed(4))),
    'invalid amount',
  );

/** Percent with up to two decimals. Blank becomes null. */
export const optionalPercent = z
  .union([z.string(), z.number()])
  .nullable()
  .default(null)
  .transform((value) => (value === null || value === '' ? null : Number(value)))
  .refine(
    (value) =>
      value === null || (value > 0 && value <= 100 && Number.isInteger(+(value * 100).toFixed(4))),
    'invalid percent',
  );

export const listQuerySchema = z.object({
  search: z.string().trim().max(100).default(''),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export interface Page<T> {
  items: T[];
  total: number;
}
