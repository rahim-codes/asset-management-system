import type { MasterResource } from '@ams/shared';
import type en from '../../../messages/en.json';

type FieldLabel = keyof typeof en.setup.fields;

export interface MasterField {
  /** Name in the schema of @ams/shared. */
  name: string;
  label: FieldLabel;
  type: 'text' | 'number' | 'checkbox' | 'select';
  /** For a select: where its choices come from. */
  from?: MasterResource;
  hint?: keyof typeof en.setup.hints;
}

export interface MasterColumn {
  label: FieldLabel;
  /** Path in the row, such as department.name. */
  path: string;
  align?: 'right';
}

interface MasterScreen {
  columns: MasterColumn[];
  fields: MasterField[];
  defaults: Record<string, string | number | boolean>;
}

const name: MasterField = { name: 'name', label: 'name', type: 'text' };
const nameBn: MasterField = { name: 'nameBn', label: 'nameBn', type: 'text' };
const code: MasterField = { name: 'code', label: 'code', type: 'text', hint: 'code' };
const phone: MasterField = { name: 'phone', label: 'phone', type: 'text' };
const email: MasterField = { name: 'email', label: 'email', type: 'text' };
const department: MasterField = {
  name: 'departmentId',
  label: 'department',
  type: 'select',
  from: 'departments',
};

const nameColumn: MasterColumn = { label: 'name', path: 'name' };
const nameBnColumn: MasterColumn = { label: 'nameBn', path: 'nameBn' };
const departmentColumn: MasterColumn = { label: 'department', path: 'department.name' };
const phoneColumn: MasterColumn = { label: 'phone', path: 'phone' };

/** What each Setup list shows. A new list needs an entry here and one in the API registry. */
export const SETUP_SCREENS: Record<MasterResource, MasterScreen> = {
  departments: {
    columns: [nameColumn, { label: 'code', path: 'code' }],
    fields: [name, code],
    defaults: { name: '', code: '' },
  },
  branches: {
    columns: [nameColumn, { label: 'code', path: 'code' }],
    fields: [name, code],
    defaults: { name: '', code: '' },
  },
  locations: {
    columns: [nameColumn, { label: 'branch', path: 'branch.name' }, departmentColumn],
    fields: [
      name,
      { name: 'branchId', label: 'branch', type: 'select', from: 'branches' },
      department,
    ],
    defaults: { name: '', branchId: '', departmentId: '' },
  },
  employees: {
    columns: [
      nameColumn,
      { label: 'employeeNo', path: 'employeeNo' },
      departmentColumn,
      { label: 'designation', path: 'designation' },
      phoneColumn,
    ],
    fields: [
      name,
      { name: 'employeeNo', label: 'employeeNo', type: 'text' },
      department,
      { name: 'designation', label: 'designation', type: 'text' },
      phone,
      email,
    ],
    defaults: { name: '', employeeNo: '', departmentId: '', designation: '', phone: '', email: '' },
  },
  suppliers: {
    columns: [
      nameColumn,
      { label: 'contactPerson', path: 'contactPerson' },
      phoneColumn,
      { label: 'isVendor', path: 'isVendor' },
    ],
    fields: [
      name,
      { name: 'contactPerson', label: 'contactPerson', type: 'text' },
      phone,
      email,
      { name: 'address', label: 'address', type: 'text' },
      { name: 'isVendor', label: 'isVendor', type: 'checkbox' },
    ],
    defaults: { name: '', contactPerson: '', phone: '', email: '', address: '', isVendor: false },
  },
  categories: {
    columns: [
      nameColumn,
      nameBnColumn,
      { label: 'codePrefix', path: 'codePrefix' },
      { label: 'depreciationRate', path: 'depreciationRate', align: 'right' },
    ],
    fields: [
      name,
      nameBn,
      { name: 'codePrefix', label: 'codePrefix', type: 'text', hint: 'codePrefix' },
      {
        name: 'depreciationRate',
        label: 'depreciationRate',
        type: 'number',
        hint: 'depreciationRate',
      },
    ],
    defaults: { name: '', nameBn: '', codePrefix: '', depreciationRate: '' },
  },
  'problem-types': {
    columns: [nameColumn, nameBnColumn, { label: 'category', path: 'category.name' }],
    fields: [
      name,
      nameBn,
      {
        name: 'categoryId',
        label: 'category',
        type: 'select',
        from: 'categories',
        hint: 'category',
      },
    ],
    defaults: { name: '', nameBn: '', categoryId: '' },
  },
  parts: {
    columns: [
      nameColumn,
      { label: 'partNo', path: 'partNo' },
      { label: 'unit', path: 'unit' },
      { label: 'minimumStock', path: 'minimumStock', align: 'right' },
      { label: 'lastPrice', path: 'lastPrice', align: 'right' },
    ],
    fields: [
      name,
      nameBn,
      { name: 'unit', label: 'unit', type: 'text' },
      { name: 'minimumStock', label: 'minimumStock', type: 'number' },
      { name: 'lastPrice', label: 'lastPrice', type: 'number' },
    ],
    defaults: { name: '', nameBn: '', unit: 'pcs', minimumStock: 0, lastPrice: '' },
  },
};
