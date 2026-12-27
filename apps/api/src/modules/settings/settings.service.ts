import { DEFAULT_SETTINGS, settingsSchema, type CompanySettings } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import { AuditService, type Actor } from '../audit/audit.service.js';

@Injectable()
export class SettingsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  get(companyId: string): Promise<CompanySettings> {
    return this.db.forCompany(companyId, (tx) => this.getInTx(tx, companyId));
  }

  /** Only changed values are stored, so a company gets a later default by itself. */
  async getInTx(tx: Tx, companyId: string): Promise<CompanySettings> {
    const rows = await tx.setting.findMany({ where: { companyId } });
    const saved = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    return settingsSchema.parse({ ...DEFAULT_SETTINGS, ...saved });
  }

  update(actor: Actor, input: CompanySettings): Promise<CompanySettings> {
    const { companyId } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const before = await this.getInTx(tx, companyId);
      const changed = Object.entries(input).filter(
        ([key, value]) => before[key as keyof CompanySettings] !== value,
      );
      for (const [key, value] of changed) {
        await tx.setting.upsert({
          where: { companyId_key: { companyId, key } },
          create: { companyId, key, value },
          update: { value },
        });
      }
      if (changed.length > 0) {
        await this.audit.recordChange(tx, actor, {
          action: 'UPDATE',
          entity: 'settings',
          entityId: companyId,
          before,
          after: input,
        });
      }
      return input;
    });
  }
}
