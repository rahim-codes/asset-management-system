import { z } from 'zod';
import {
  ALL_PERMISSIONS,
  PERMISSION_MODULES,
  type PermissionKey,
} from '../constants/permissions.js';
import { DATA_SCOPES, type DataScope } from '../constants/roles.js';
import {
  listQuerySchema,
  optionalEmail,
  optionalId,
  optionalPhone,
  requiredText,
  shortCode,
} from './fields.js';

const permissionId = z.enum(ALL_PERMISSIONS as [PermissionKey, ...PermissionKey[]]);
const ids = z.array(z.uuid()).max(200).default([]);

export const roleSchema = z.object({
  name: requiredText(60),
  dataScope: z.enum(DATA_SCOPES),
  requiresTwoFactor: z.boolean().default(false),
  permissions: z.array(permissionId).max(ALL_PERMISSIONS.length),
  departmentIds: ids,
});
export type RoleInput = z.infer<typeof roleSchema>;

export interface RoleSummary {
  id: string;
  key: string | null;
  name: string;
  dataScope: DataScope;
  requiresTwoFactor: boolean;
  userCount: number;
  permissions: PermissionKey[];
  departmentIds: string[];
}

export const userSchema = z
  .object({
    name: requiredText(100),
    email: optionalEmail,
    phone: optionalPhone,
    roleId: z.uuid(),
    employeeId: optionalId,
    departmentIds: ids,
    isActive: z.boolean().default(true),
    /** Exceptions for this one user. Only a Super Admin may send them. */
    overrides: z
      .array(z.object({ permission: permissionId, allowed: z.boolean() }))
      .max(ALL_PERMISSIONS.length)
      .default([]),
  })
  .refine((user) => user.email || user.phone, { path: ['email'], message: 'email or phone' });
export type UserInput = z.infer<typeof userSchema>;

export const userQuerySchema = listQuerySchema.extend({ roleId: z.uuid().optional() });
export type UserQuery = z.infer<typeof userQuerySchema>;

export interface UserRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  employeeId: string | null;
  hasTwoFactor: boolean;
  lastLoginAt: string | null;
  role: { id: string; key: string | null; name: string };
  departmentIds: string[];
  overrides: { permission: PermissionKey; allowed: boolean }[];
}

/** Shown to the admin once, to hand over to the user. */
export interface TemporaryPassword {
  temporaryPassword: string;
}

const password = z.string().min(8).max(128);
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1).max(128), newPassword: password })
  .refine((value) => value.newPassword !== value.currentPassword, {
    path: ['newPassword'],
    message: 'same as before',
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

const disabledModules = z.array(z.enum(PERMISSION_MODULES)).default([]);

export const newCompanySchema = z.object({
  code: shortCode,
  name: requiredText(150),
  adminName: requiredText(100),
  adminEmail: z.email().max(254).toLowerCase(),
  disabledModules,
});
export type NewCompanyInput = z.infer<typeof newCompanySchema>;

export const companySchema = z.object({
  name: requiredText(150),
  isActive: z.boolean(),
  disabledModules,
});
export type CompanyInput = z.infer<typeof companySchema>;

export interface CompanyRow extends CompanyInput {
  id: string;
  code: string;
  createdAt: string;
}
