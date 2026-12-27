import { z } from 'zod';
import {
  listQuerySchema,
  optionalDate,
  optionalId,
  optionalMoney,
  optionalText,
  requiredText,
  type Page,
} from './fields.js';

/** FR-37 */
export const licenseSchema = z.object({
  name: requiredText(150),
  supplierId: optionalId,
  /** How many people or computers may use it. */
  seats: z.coerce.number().int().min(1).max(100_000),
  purchasedOn: optionalDate,
  /** Empty: it never ends. */
  expiresOn: optionalDate,
  cost: optionalMoney,
  /** Left out: the saved key stays. Empty: no key. */
  licenseKey: z.string().trim().max(500).optional(),
  note: optionalText(500),
  isActive: z.boolean().default(true),
});
export type LicenseInput = z.infer<typeof licenseSchema>;

export const licenseSeatSchema = z
  .object({ employeeId: optionalId, assetId: optionalId })
  .refine(({ employeeId, assetId }) => employeeId || assetId, {
    path: ['employeeId'],
    message: 'a person or a computer',
  });
export type LicenseSeatInput = z.infer<typeof licenseSeatSchema>;

/** ENDING: within the days of the warranty alert. */
export const LICENSE_STATES = ['VALID', 'ENDING', 'ENDED', 'OFF'] as const;
export type LicenseState = (typeof LICENSE_STATES)[number];

export const licenseQuerySchema = listQuerySchema.extend({
  state: z.enum(LICENSE_STATES).optional(),
});
export type LicenseQuery = z.infer<typeof licenseQuerySchema>;

export interface LicenseRow {
  id: string;
  name: string;
  supplier: { id: string; name: string } | null;
  seats: number;
  used: number;
  purchasedOn: string | null;
  expiresOn: string | null;
  /** Below zero when it has ended. Null when it never ends. */
  daysLeft: number | null;
  cost: string | null;
  hasKey: boolean;
  note: string | null;
  isActive: boolean;
  state: LicenseState;
}

export interface LicenseList extends Page<LicenseRow> {
  counts: Record<LicenseState, number>;
}

export interface LicenseSeat {
  id: string;
  employee: { name: string; employeeNo: string; department: string; isActive: boolean } | null;
  asset: { assetCode: string; name: string } | null;
  givenBy: string;
  givenAt: string;
}

export interface LicenseDetail extends LicenseRow {
  users: LicenseSeat[];
}
