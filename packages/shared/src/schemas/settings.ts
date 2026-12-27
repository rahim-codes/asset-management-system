import { z } from 'zod';

const whole = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

/** "a@x.com, b@x.com". Written with commas, semicolons or on several lines. */
const emailList = z
  .string()
  .max(1000)
  .transform((value) =>
    [...new Set(value.toLowerCase().split(/[\s,;]+/))].filter(Boolean).join(', '),
  )
  .refine(
    (value) => !value || value.split(', ').every((email) => z.email().safeParse(email).success),
    'invalid email',
  );

/** Business rules a company can change (SRS section 6 and 11). */
export const settingsSchema = z.object({
  urgentTicketHours: whole(1, 720),
  normalTicketHours: whole(1, 2160),
  approvalLimit: whole(0, 100_000_000),
  autoCloseDays: whole(1, 90),
  replaceCostPercent: whole(1, 500),
  replaceRepairCount: whole(1, 100),
  warrantyAlertDays: whole(1, 365),
  /** 7 is July, the first month of the financial year. */
  budgetStartMonth: whole(1, 12),
  /** Who gets the summary of the month (FR-39). Empty: nobody. */
  summaryEmails: emailList,
});
export type CompanySettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: CompanySettings = {
  urgentTicketHours: 4,
  normalTicketHours: 48,
  approvalLimit: 5000,
  autoCloseDays: 3,
  replaceCostPercent: 50,
  replaceRepairCount: 3,
  warrantyAlertDays: 30,
  budgetStartMonth: 7,
  summaryEmails: '',
};
