import type { SessionUser } from '@ams/shared';
import type { Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';

/** Departments of a user with scope DEPARTMENT: those of the role and the user's own. */
export async function departmentIdsOf(tx: Tx, user: SessionUser): Promise<string[]> {
  const companyId = user.company.id;
  const ofRole = await tx.roleDepartment.findMany({ where: { companyId, roleId: user.role.id } });
  const ofUser = await tx.userDepartment.findMany({ where: { companyId, userId: user.id } });
  return [...new Set([...ofRole, ...ofUser].map((row) => row.departmentId))];
}

/** Which assets a user may see. Every asset query must include it. */
export async function assetScope(tx: Tx, user: SessionUser): Promise<Prisma.AssetWhereInput> {
  const companyId = user.company.id;
  switch (user.role.dataScope) {
    case 'ALL':
      return { companyId };
    case 'DEPARTMENT':
      return { companyId, departmentId: { in: await departmentIdsOf(tx, user) } };
    case 'OWN': {
      const { employeeId } = await tx.user.findUniqueOrThrow({
        where: { companyId_id: { companyId, id: user.id } },
        select: { employeeId: true },
      });
      // The assets of their tickets too: a technician must see the machine they repair.
      const own: Prisma.AssetWhereInput[] = [{ tickets: { some: { assignedToId: user.id } } }];
      // A user who is not linked to an employee has no asset. A null filter would show all unused ones.
      if (employeeId) own.push({ employeeId });
      return { companyId, OR: own };
    }
  }
}
