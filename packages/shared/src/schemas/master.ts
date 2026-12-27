import { z } from 'zod';
import {
  optionalEmail,
  optionalId,
  optionalMoney,
  optionalPercent,
  optionalPhone,
  optionalText,
  requiredText,
  shortCode,
} from './fields.js';

const isActive = z.boolean().default(true);

/** Everything the Setup screen manages. The key is also the API address. */
export const masterSchemas = {
  departments: z.object({ code: shortCode, name: requiredText(100), isActive }),
  branches: z.object({ code: shortCode, name: requiredText(100), isActive }),
  locations: z.object({
    name: requiredText(100),
    branchId: z.uuid(),
    departmentId: optionalId,
    isActive,
  }),
  employees: z.object({
    employeeNo: requiredText(30),
    name: requiredText(100),
    departmentId: z.uuid(),
    designation: optionalText(100),
    phone: optionalPhone,
    email: optionalEmail,
    isActive,
  }),
  suppliers: z.object({
    name: requiredText(150),
    contactPerson: optionalText(100),
    phone: optionalPhone,
    email: optionalEmail,
    address: optionalText(300),
    isVendor: z.boolean().default(false),
    isActive,
  }),
  categories: z.object({
    codePrefix: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{2,5}-[A-Z0-9]{2,5}$/),
    name: requiredText(100),
    nameBn: optionalText(100),
    /** FR-34: how much of the price is lost each year. */
    depreciationRate: optionalPercent,
    isActive,
  }),
  'problem-types': z.object({
    name: requiredText(100),
    nameBn: optionalText(100),
    categoryId: optionalId,
    isActive,
  }),
  parts: z.object({
    name: requiredText(150),
    nameBn: optionalText(150),
    unit: requiredText(20),
    minimumStock: z.coerce.number().int().min(0).max(1_000_000),
    lastPrice: optionalMoney,
    isActive,
  }),
} as const;

export type MasterResource = keyof typeof masterSchemas;
export const MASTER_RESOURCES = Object.keys(masterSchemas) as MasterResource[];

export interface MasterRow {
  id: string;
  isActive: boolean;
  [column: string]: unknown;
}

/** An active record, for a select box. */
export interface MasterOption {
  id: string;
  name: string;
  nameBn?: string | null;
  code?: string;
  codePrefix?: string;
  employeeNo?: string;
  branchId?: string;
  departmentId?: string | null;
  categoryId?: string | null;
  isOther?: boolean;
  isVendor?: boolean;
  unit?: string;
}
