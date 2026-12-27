import { ALL_PERMISSIONS, type PermissionKey, type SessionUser } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';

interface PermissionSources {
  roleKey: string | null;
  rolePermissions: string[];
  overrides: { permissionId: string; allowed: boolean }[];
  disabledModules: string[];
}

/** Role permissions, plus or minus the user's own changes, without modules the company does not have. */
export function resolvePermissions(sources: PermissionSources): PermissionKey[] {
  // The Super Admin always keeps everything, so a company can not lock itself out.
  const isSuperAdmin = sources.roleKey === 'SUPER_ADMIN';
  const granted = new Set(isSuperAdmin ? ALL_PERMISSIONS : sources.rolePermissions);
  if (!isSuperAdmin) {
    for (const { permissionId, allowed } of sources.overrides) {
      if (allowed) granted.add(permissionId);
      else granted.delete(permissionId);
    }
  }
  const disabled = new Set(sources.disabledModules);
  return ALL_PERMISSIONS.filter((key) => granted.has(key) && !disabled.has(key.split('.')[0]!));
}

const SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  locale: true,
  theme: true,
  mustChangePassword: true,
  company: {
    select: {
      id: true,
      code: true,
      name: true,
      modules: { where: { enabled: false }, select: { module: true } },
    },
  },
  role: {
    select: {
      id: true,
      key: true,
      name: true,
      dataScope: true,
      permissions: { select: { permissionId: true } },
    },
  },
  permissions: { select: { permissionId: true, allowed: true } },
} satisfies Prisma.UserSelect;

function toSessionUser(user: Prisma.UserGetPayload<{ select: typeof SELECT }>): SessionUser {
  const { company, role, permissions: overrides, ...profile } = user;
  return {
    ...profile,
    company: { id: company.id, code: company.code, name: company.name },
    role: { id: role.id, key: role.key, name: role.name, dataScope: role.dataScope },
    permissions: resolvePermissions({
      roleKey: role.key,
      rolePermissions: role.permissions.map((row) => row.permissionId),
      overrides,
      disabledModules: company.modules.map((row) => row.module),
    }),
  };
}

@Injectable()
export class SessionUserService {
  constructor(private readonly db: DatabaseService) {}

  /** Null when the user or the company does not exist or is switched off. */
  find(companyId: string, userId: string): Promise<SessionUser | null> {
    return this.db.forCompany(companyId, (tx) => this.findInTx(tx, companyId, userId));
  }

  async findInTx(tx: Tx, companyId: string, userId: string): Promise<SessionUser | null> {
    const user = await tx.user.findFirst({
      where: { id: userId, companyId, isActive: true, company: { isActive: true } },
      select: SELECT,
    });
    return user && toSessionUser(user);
  }

  /** Everybody who can sign in, with what they may do. */
  async listInTx(tx: Tx, companyId: string): Promise<SessionUser[]> {
    const users = await tx.user.findMany({
      where: { companyId, isActive: true, company: { isActive: true } },
      select: SELECT,
    });
    return users.map(toSessionUser);
  }
}
