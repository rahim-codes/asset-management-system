import { z } from 'zod';
import { normalizePhone } from './fields.js';
import { LOCALES, THEMES } from '../constants/preferences.js';

export const loginSchema = z.object({
  companyCode: z.string().trim().min(1).max(20).toUpperCase(),
  /** Email address or mobile number. */
  identifier: z
    .string()
    .trim()
    .min(1)
    .max(254)
    .toLowerCase()
    .transform((value) => (value.includes('@') ? value : normalizePhone(value))),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().default(false),
});
export type LoginInput = z.infer<typeof loginSchema>;

const challengeToken = z.string().min(1).max(2048);

export const twoFactorSetupSchema = z.object({ challengeToken });
export type TwoFactorSetupInput = z.infer<typeof twoFactorSetupSchema>;

export const twoFactorEnableSchema = z.object({
  challengeToken,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
});
export type TwoFactorEnableInput = z.infer<typeof twoFactorEnableSchema>;

/** Accepts the 6 digit app code or a recovery code such as ABCDE-12345. */
export const twoFactorVerifySchema = z.object({
  challengeToken,
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(\d{6}|[A-Z2-9]{5}-?[A-Z2-9]{5})$/),
});
export type TwoFactorVerifyInput = z.infer<typeof twoFactorVerifySchema>;

export const preferencesSchema = z
  .object({ locale: z.enum(LOCALES), theme: z.enum(THEMES) })
  .partial()
  .refine((value) => Object.keys(value).length > 0);
export type PreferencesInput = z.infer<typeof preferencesSchema>;
