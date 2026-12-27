/** Every module a role can be given access to, in the order the permission screen shows them. */
export const PERMISSION_MODULES = [
  'assets',
  'stickers',
  'tickets',
  'service_reports',
  'parts_stock',
  'gate_pass',
  'transfer',
  'scrap',
  'maintenance',
  'physical_audit',
  'requisition',
  'licenses',
  'reports',
  'users',
] as const;

export const PERMISSION_ACTIONS = [
  'view',
  'add',
  'edit',
  'delete',
  'approve',
  'print',
  'export',
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number];
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];
export type PermissionKey = `${PermissionModule}.${PermissionAction}`;

export const permissionKey = (module: PermissionModule, action: PermissionAction): PermissionKey =>
  `${module}.${action}`;

export const ALL_PERMISSIONS: readonly PermissionKey[] = PERMISSION_MODULES.flatMap((module) =>
  PERMISSION_ACTIONS.map((action) => permissionKey(module, action)),
);
