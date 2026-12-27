import { randomUUID } from 'node:crypto';
import { COMPANY_ROLE_TEMPLATES, PLATFORM_ROLE_TEMPLATE, type SystemRole } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { addStarterData } from '../master/starter-data.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';

export interface NewCompany {
  code: string;
  name: string;
  isPlatform?: boolean;
}

export interface ProvisionedCompany {
  id: string;
  roleIds: Partial<Record<SystemRole, string>>;
}

/** Creates a company with everything it needs on day one. */
@Injectable()
export class CompanyProvisioningService {
  constructor(private readonly db: DatabaseService) {}

  /** `extra` runs in the same transaction, for example to add the first Super Admin. */
  create(
    { code, name, isPlatform = false }: NewCompany,
    extra?: (tx: Tx, company: ProvisionedCompany) => Promise<void>,
  ): Promise<ProvisionedCompany> {
    const id = randomUUID();
    // It writes many rows one by one, which takes a while on a slow server.
    const options = { timeoutMs: 60_000 };
    return this.db.forCompany(
      id,
      async (tx) => {
        await tx.company.create({ data: { id, code: code.toUpperCase(), name, isPlatform } });
        if (!isPlatform) {
          await tx.branch.create({ data: { companyId: id, code: 'HO', name: 'Head office' } });
          await addStarterData(tx, id);
        }
        const company = { id, roleIds: await this.createRoles(tx, id, isPlatform) };
        await extra?.(tx, company);
        return company;
      },
      options,
    );
  }

  private async createRoles(tx: Tx, companyId: string, isPlatform: boolean) {
    const templates = isPlatform ? [PLATFORM_ROLE_TEMPLATE] : COMPANY_ROLE_TEMPLATES;
    const roleIds: ProvisionedCompany['roleIds'] = {};
    for (const { permissions, ...role } of templates) {
      const { id: roleId } = await tx.role.create({ data: { companyId, ...role } });
      await tx.rolePermission.createMany({
        data: permissions.map((permissionId) => ({ companyId, roleId, permissionId })),
      });
      roleIds[role.key] = roleId;
    }
    return roleIds;
  }
}
