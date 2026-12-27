import type { PermissionKey, RoleInput, RoleSummary } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AuditService, type Actor } from '../audit/audit.service.js';

const SUMMARY = {
  id: true,
  key: true,
  name: true,
  dataScope: true,
  requiresTwoFactor: true,
  permissions: { select: { permissionId: true } },
  departments: { select: { departmentId: true } },
  _count: { select: { users: true } },
} satisfies Prisma.RoleSelect;

const toSummary = ({
  permissions,
  departments,
  _count,
  ...role
}: Prisma.RoleGetPayload<{ select: typeof SUMMARY }>): RoleSummary => ({
  ...role,
  userCount: _count.users,
  permissions: permissions.map((row) => row.permissionId as PermissionKey),
  departmentIds: departments.map((row) => row.departmentId),
});

@Injectable()
export class RolesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  list(companyId: string): Promise<RoleSummary[]> {
    return this.db.forCompany(companyId, async (tx) => {
      // Ready-made roles were created first, in the order of the SRS.
      const roles = await tx.role.findMany({
        where: { companyId },
        select: SUMMARY,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      return roles.map(toSummary);
    });
  }

  create(actor: Actor, input: RoleInput): Promise<RoleSummary> {
    const { companyId } = actor;
    const { permissions, departmentIds, ...data } = input;
    return this.db.forCompany(companyId, async (tx) => {
      const { id } = await tx.role.create({ data: { ...data, companyId } });
      await this.replaceAccess(tx, companyId, id, { permissions, departmentIds });
      const after = await this.findInTx(tx, companyId, id);
      await this.audit.recordChange(tx, actor, {
        action: 'CREATE',
        entity: 'role',
        entityId: id,
        after,
      });
      return after;
    });
  }

  update(actor: Actor, id: string, input: RoleInput): Promise<RoleSummary> {
    const { companyId } = actor;
    const { permissions, departmentIds, ...data } = input;
    return this.db.forCompany(companyId, async (tx) => {
      const before = await this.findInTx(tx, companyId, id);
      if (before.key === 'SUPER_ADMIN') throw new AppException('FORBIDDEN');
      await tx.role.update({ where: { companyId_id: { companyId, id } }, data });
      await this.replaceAccess(tx, companyId, id, { permissions, departmentIds });
      const after = await this.findInTx(tx, companyId, id);
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'role',
        entityId: id,
        before,
        after,
      });
      return after;
    });
  }

  remove(actor: Actor, id: string): Promise<void> {
    const { companyId } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const before = await this.findInTx(tx, companyId, id);
      if (before.key) throw new AppException('FORBIDDEN');
      if (before.userCount > 0) throw new AppException('ROLE_IN_USE');
      await tx.role.delete({ where: { companyId_id: { companyId, id } } });
      await this.audit.recordChange(tx, actor, {
        action: 'DELETE',
        entity: 'role',
        entityId: id,
        before,
      });
    });
  }

  async findInTx(tx: Tx, companyId: string, id: string): Promise<RoleSummary> {
    const role = await tx.role.findUnique({
      where: { companyId_id: { companyId, id } },
      select: SUMMARY,
    });
    if (!role) throw new AppException('NOT_FOUND');
    return toSummary(role);
  }

  private async replaceAccess(
    tx: Tx,
    companyId: string,
    roleId: string,
    { permissions, departmentIds }: Pick<RoleInput, 'permissions' | 'departmentIds'>,
  ) {
    const where = { companyId, roleId };
    await tx.rolePermission.deleteMany({ where });
    await tx.rolePermission.createMany({
      data: [...new Set(permissions)].map((permissionId) => ({ ...where, permissionId })),
    });
    await tx.roleDepartment.deleteMany({ where });
    await tx.roleDepartment.createMany({
      data: [...new Set(departmentIds)].map((departmentId) => ({ ...where, departmentId })),
    });
  }
}
