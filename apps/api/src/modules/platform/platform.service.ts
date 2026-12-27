import {
  PERMISSION_MODULES,
  type CompanyInput,
  type CompanyRow,
  type NewCompanyInput,
  type PermissionModule,
  type TemporaryPassword,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Company } from '../../generated/prisma/client.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { PasswordService } from '../auth/password.service.js';
import { CompanyProvisioningService } from '../companies/company-provisioning.service.js';

/** For the people who run the software. They manage companies and never see what is inside one. */
@Injectable()
export class PlatformService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly passwords: PasswordService,
    private readonly provisioning: CompanyProvisioningService,
  ) {}

  async list(): Promise<CompanyRow[]> {
    const companies = await this.db.listClientCompanies();
    const rows: CompanyRow[] = [];
    for (const company of companies) {
      rows.push(await this.db.forCompany(company.id, (tx) => this.toRow(tx, company)));
    }
    return rows;
  }

  async create(actor: Actor, input: NewCompanyInput): Promise<TemporaryPassword> {
    const temporaryPassword = this.passwords.createTemporary();
    const passwordHash = await this.passwords.hash(temporaryPassword);
    const company = await this.provisioning.create(input, async (tx, { id, roleIds }) => {
      await tx.user.create({
        data: {
          companyId: id,
          roleId: roleIds.SUPER_ADMIN!,
          name: input.adminName,
          email: input.adminEmail,
          passwordHash,
          mustChangePassword: true,
        },
      });
      await this.saveModules(tx, id, input.disabledModules);
    });
    await this.log(actor, 'CREATE', company.id, undefined, input);
    return { temporaryPassword };
  }

  async update(actor: Actor, id: string, input: CompanyInput): Promise<CompanyRow> {
    const { before, after } = await this.db.forCompany(id, async (tx) => {
      const company = await tx.company.findFirst({ where: { id, isPlatform: false } });
      if (!company) throw new AppException('NOT_FOUND');
      const oldRow = await this.toRow(tx, company);
      const updated = await tx.company.update({
        where: { id },
        data: { name: input.name, isActive: input.isActive },
      });
      await this.saveModules(tx, id, input.disabledModules);
      return { before: oldRow, after: await this.toRow(tx, updated) };
    });
    await this.log(actor, 'UPDATE', id, before, after);
    return after;
  }

  /** Kept in the platform's own log: the change was not made by a user of the client. */
  private log(actor: Actor, action: string, entityId: string, before: unknown, after: unknown) {
    return this.db.forCompany(actor.companyId, (tx) =>
      this.audit.recordChange(tx, actor, { action, entity: 'company', entityId, before, after }),
    );
  }

  private async saveModules(tx: Tx, companyId: string, disabled: PermissionModule[]) {
    await tx.companyModule.deleteMany({ where: { companyId } });
    await tx.companyModule.createMany({
      data: [...new Set(disabled)].map((module) => ({ companyId, module, enabled: false })),
    });
  }

  private async toRow(tx: Tx, company: Company): Promise<CompanyRow> {
    const disabled = await tx.companyModule.findMany({
      where: { companyId: company.id, enabled: false },
    });
    return {
      id: company.id,
      code: company.code,
      name: company.name,
      isActive: company.isActive,
      createdAt: company.createdAt.toISOString(),
      disabledModules: PERMISSION_MODULES.filter((key) =>
        disabled.some((row) => row.module === key),
      ),
    };
  }
}
