import type {
  Page,
  PermissionKey,
  SessionUser,
  TemporaryPassword,
  UserInput,
  UserQuery,
  UserRow,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { PasswordService } from '../auth/password.service.js';
import { TokenService } from '../auth/token.service.js';
import { RolesService } from './roles.service.js';

// No password hash and no 2-step secret, so this row is safe for the API and the audit log.
const ROW = {
  id: true,
  name: true,
  email: true,
  phone: true,
  isActive: true,
  employeeId: true,
  twoFactorEnabledAt: true,
  lastLoginAt: true,
  role: { select: { id: true, key: true, name: true } },
  departments: { select: { departmentId: true } },
  permissions: { select: { permissionId: true, allowed: true } },
} satisfies Prisma.UserSelect;

const toRow = ({
  twoFactorEnabledAt,
  lastLoginAt,
  departments,
  permissions,
  ...user
}: Prisma.UserGetPayload<{ select: typeof ROW }>): UserRow => ({
  ...user,
  hasTwoFactor: twoFactorEnabledAt !== null,
  lastLoginAt: lastLoginAt?.toISOString() ?? null,
  departmentIds: departments.map((row) => row.departmentId),
  overrides: permissions.map((row) => ({
    permission: row.permissionId as PermissionKey,
    allowed: row.allowed,
  })),
});

const isSuperAdmin = (user: SessionUser) => user.role.key === 'SUPER_ADMIN';

@Injectable()
export class UsersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly roles: RolesService,
  ) {}

  list(companyId: string, query: UserQuery): Promise<Page<UserRow>> {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    const where: Prisma.UserWhereInput = {
      companyId,
      roleId: query.roleId,
      ...(query.search && { OR: [{ name: contains }, { email: contains }, { phone: contains }] }),
    };
    return this.db.forCompany(companyId, async (tx) => {
      const users = await tx.user.findMany({
        where,
        select: ROW,
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return { items: users.map(toRow), total: await tx.user.count({ where }) };
    });
  }

  async create(actor: Actor, input: UserInput): Promise<TemporaryPassword & { id: string }> {
    const { companyId } = actor;
    const temporaryPassword = this.passwords.createTemporary();
    const passwordHash = await this.passwords.hash(temporaryPassword);
    const { departmentIds, overrides, ...data } = input;
    return this.db.forCompany(companyId, async (tx) => {
      await this.assertMayGiveRole(tx, actor, input.roleId);
      if (overrides.length > 0 && !isSuperAdmin(actor.user)) throw new AppException('FORBIDDEN');
      const { id } = await tx.user.create({
        data: { ...data, companyId, passwordHash, mustChangePassword: true },
      });
      await this.replaceAccess(tx, companyId, id, { departmentIds, overrides });
      await this.audit.recordChange(tx, actor, {
        action: 'CREATE',
        entity: 'user',
        entityId: id,
        after: await this.findInTx(tx, companyId, id),
      });
      return { id, temporaryPassword };
    });
  }

  update(actor: Actor, id: string, input: UserInput): Promise<UserRow> {
    const { companyId } = actor;
    const { departmentIds, overrides, ...data } = input;
    return this.db.forCompany(companyId, async (tx) => {
      const before = await this.findInTx(tx, companyId, id);
      await this.assertMayManage(tx, actor, before);
      await this.assertMayGiveRole(tx, actor, input.roleId);

      const isSelf = id === actor.user.id;
      if (isSelf && (input.roleId !== before.role.id || !input.isActive)) {
        throw new AppException('FORBIDDEN');
      }
      const sortKey = (list: UserInput['overrides']) =>
        list
          .map((row) => `${row.permission}:${row.allowed}`)
          .sort()
          .join();
      if (!isSuperAdmin(actor.user) && sortKey(overrides) !== sortKey(before.overrides)) {
        throw new AppException('FORBIDDEN');
      }

      await tx.user.update({ where: { companyId_id: { companyId, id } }, data });
      await this.replaceAccess(tx, companyId, id, { departmentIds, overrides });
      if (before.role.key === 'SUPER_ADMIN') await this.assertSuperAdminLeft(tx, companyId);
      if (!input.isActive) await this.tokens.endAllSessions(tx, { companyId, userId: id });

      const after = await this.findInTx(tx, companyId, id);
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'user',
        entityId: id,
        before,
        after,
      });
      return after;
    });
  }

  async resetPassword(actor: Actor, id: string): Promise<TemporaryPassword> {
    const temporaryPassword = this.passwords.createTemporary();
    const passwordHash = await this.passwords.hash(temporaryPassword);
    await this.resetLogin(actor, id, 'PASSWORD_RESET', () => ({
      passwordHash,
      mustChangePassword: true,
    }));
    return { temporaryPassword };
  }

  /** For a user who lost both the phone and the recovery codes. */
  resetTwoFactor(actor: Actor, id: string): Promise<void> {
    return this.resetLogin(actor, id, 'TWO_FACTOR_RESET', () => ({
      twoFactorSecret: null,
      twoFactorEnabledAt: null,
      twoFactorLastStep: null,
      recoveryCodes: { deleteMany: {} },
    }));
  }

  private resetLogin(
    actor: Actor,
    id: string,
    action: string,
    data: () => Prisma.UserUpdateInput,
  ): Promise<void> {
    const { companyId } = actor;
    // Someone who takes over an open session must not be able to lock the owner out.
    if (id === actor.user.id) throw new AppException('FORBIDDEN');
    return this.db.forCompany(companyId, async (tx) => {
      await this.assertMayManage(tx, actor, await this.findInTx(tx, companyId, id));
      await tx.user.update({
        where: { companyId_id: { companyId, id } },
        data: { ...data(), failedLoginCount: 0, lockedUntil: null },
      });
      await this.tokens.endAllSessions(tx, { companyId, userId: id });
      await this.audit.recordChange(tx, actor, { action, entity: 'user', entityId: id });
    });
  }

  private async findInTx(tx: Tx, companyId: string, id: string): Promise<UserRow> {
    const user = await tx.user.findUnique({
      where: { companyId_id: { companyId, id } },
      select: ROW,
    });
    if (!user) throw new AppException('NOT_FOUND');
    return toRow(user);
  }

  /**
   * Nobody can create or take over an account that can do more than they can.
   * Without this, "edit users" would be the same as being Super Admin.
   */
  private async assertMayGiveRole(tx: Tx, actor: Actor, roleId: string) {
    const role = await this.roles.findInTx(tx, actor.companyId, roleId);
    if (isSuperAdmin(actor.user)) return;
    const allowed =
      role.key !== 'SUPER_ADMIN' &&
      actor.user.role.dataScope === 'ALL' &&
      role.permissions.every((key) => actor.user.permissions.includes(key));
    if (!allowed) throw new AppException('FORBIDDEN');
  }

  private async assertMayManage(tx: Tx, actor: Actor, target: UserRow) {
    await this.assertMayGiveRole(tx, actor, target.role.id);
    if (isSuperAdmin(actor.user)) return;
    const hasMore = target.overrides.some(
      (row) => row.allowed && !actor.user.permissions.includes(row.permission),
    );
    if (hasMore) throw new AppException('FORBIDDEN');
  }

  private async assertSuperAdminLeft(tx: Tx, companyId: string) {
    const left = await tx.user.count({
      where: { companyId, isActive: true, role: { key: 'SUPER_ADMIN' } },
    });
    if (left === 0) throw new AppException('LAST_SUPER_ADMIN');
  }

  private async replaceAccess(
    tx: Tx,
    companyId: string,
    userId: string,
    { departmentIds, overrides }: Pick<UserInput, 'departmentIds' | 'overrides'>,
  ) {
    const where = { companyId, userId };
    await tx.userDepartment.deleteMany({ where });
    await tx.userDepartment.createMany({
      data: [...new Set(departmentIds)].map((departmentId) => ({ ...where, departmentId })),
    });
    await tx.userPermission.deleteMany({ where });
    await tx.userPermission.createMany({
      data: overrides.map(({ permission, allowed }) => ({
        ...where,
        permissionId: permission,
        allowed,
      })),
    });
  }
}
