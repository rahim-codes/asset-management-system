import {
  ALL_PERMISSIONS,
  permissionKey,
  type PermissionAction,
  type PermissionKey,
  type PermissionModule,
} from './permissions.js';

export const SYSTEM_ROLES = [
  'PLATFORM_ADMIN',
  'SUPER_ADMIN',
  'ASSET_MANAGER',
  'DEPARTMENT_HEAD',
  'TECHNICIAN',
  'STORE',
  'GENERAL_USER',
] as const;
export type SystemRole = (typeof SYSTEM_ROLES)[number];

/** ALL: whole company. DEPARTMENT: chosen departments. OWN: only what is assigned to or raised by the user. */
export const DATA_SCOPES = ['ALL', 'DEPARTMENT', 'OWN'] as const;
export type DataScope = (typeof DATA_SCOPES)[number];

export interface RoleTemplate {
  key: SystemRole;
  name: string;
  dataScope: DataScope;
  requiresTwoFactor: boolean;
  permissions: readonly PermissionKey[];
}

type Grants = Partial<Record<PermissionModule, readonly PermissionAction[]>>;

const grant = (grants: Grants): PermissionKey[] =>
  (Object.entries(grants) as [PermissionModule, readonly PermissionAction[]][]).flatMap(
    ([module, actions]) => actions.map((action) => permissionKey(module, action)),
  );

/** Roles every new client company starts with. The Super Admin can change them later. */
export const COMPANY_ROLE_TEMPLATES: readonly RoleTemplate[] = [
  {
    key: 'SUPER_ADMIN',
    name: 'Super Admin',
    dataScope: 'ALL',
    requiresTwoFactor: true,
    permissions: ALL_PERMISSIONS,
  },
  {
    key: 'ASSET_MANAGER',
    name: 'Asset Manager',
    dataScope: 'ALL',
    requiresTwoFactor: false,
    permissions: grant({
      assets: ['view', 'add', 'edit', 'print', 'export'],
      stickers: ['view', 'add', 'edit', 'print', 'export'],
      tickets: ['view', 'add', 'edit', 'print', 'export'],
      service_reports: ['view', 'approve', 'print', 'export'],
      parts_stock: ['view', 'export'],
      gate_pass: ['view', 'add', 'edit', 'approve', 'print', 'export'],
      transfer: ['view', 'add', 'edit', 'approve', 'print', 'export'],
      scrap: ['view', 'add', 'print', 'export'],
      maintenance: ['view', 'add', 'edit', 'print', 'export'],
      physical_audit: ['view', 'add', 'edit', 'print', 'export'],
      requisition: ['view', 'add', 'edit', 'approve', 'print', 'export'],
      licenses: ['view', 'add', 'edit', 'print', 'export'],
      reports: ['view', 'print', 'export'],
    }),
  },
  {
    key: 'DEPARTMENT_HEAD',
    name: 'Department Head',
    dataScope: 'DEPARTMENT',
    requiresTwoFactor: false,
    permissions: grant({
      assets: ['view'],
      tickets: ['view', 'add'],
      service_reports: ['view', 'approve', 'print'],
      transfer: ['view', 'approve'],
      scrap: ['view', 'approve'],
      maintenance: ['view'],
      physical_audit: ['view', 'edit'],
      requisition: ['view', 'add', 'approve'],
      reports: ['view', 'print', 'export'],
    }),
  },
  {
    key: 'TECHNICIAN',
    name: 'Technician',
    dataScope: 'OWN',
    requiresTwoFactor: false,
    permissions: grant({
      assets: ['view'],
      tickets: ['view', 'edit'],
      service_reports: ['view', 'add', 'edit', 'print'],
      requisition: ['view', 'add'],
    }),
  },
  {
    key: 'STORE',
    name: 'Store',
    dataScope: 'ALL',
    requiresTwoFactor: false,
    permissions: grant({
      tickets: ['view'],
      parts_stock: ['view', 'add', 'edit', 'print', 'export'],
      gate_pass: ['view', 'add', 'edit', 'print'],
      requisition: ['view', 'add', 'edit', 'print'],
    }),
  },
  {
    key: 'GENERAL_USER',
    name: 'General User',
    dataScope: 'OWN',
    requiresTwoFactor: false,
    permissions: grant({
      assets: ['view'],
      tickets: ['view', 'add'],
      requisition: ['view', 'add'],
    }),
  },
];

/** Lives only in the platform company and never sees client data. */
export const PLATFORM_ROLE_TEMPLATE: RoleTemplate = {
  key: 'PLATFORM_ADMIN',
  name: 'Platform Admin',
  dataScope: 'OWN',
  requiresTwoFactor: true,
  permissions: [],
};
