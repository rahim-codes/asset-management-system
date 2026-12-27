import { budgetPeriod, budgetYearOf, type BudgetsInput, type BudgetYear } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { dayInDhaka } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { budgetUse } from './budget-use.js';

@Injectable()
export class BudgetsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
  ) {}

  /** Without a year: the one of today. */
  find(companyId: string, year?: number): Promise<BudgetYear> {
    return this.db.forCompany(companyId, (tx) => this.read(tx, companyId, year));
  }

  save(actor: Actor, year: number, { items }: BudgetsInput): Promise<BudgetYear> {
    const { companyId } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const before = await this.read(tx, companyId, year);
      for (const [index, { departmentId, amount }] of items.entries()) {
        const row = before.items.find((item) => item.departmentId === departmentId);
        if (!row) {
          throw new AppException('VALIDATION_FAILED', {
            [`items.${index}.departmentId`]: 'unknown',
          });
        }
        if ((row.amount === null ? null : Number(row.amount)) === amount) continue;
        await tx.departmentBudget.upsert({
          where: { companyId_departmentId_year: { companyId, departmentId, year } },
          create: { companyId, departmentId, year, amount },
          update: { amount },
        });
        const label = { name: `${row.department} ${year}` };
        await this.audit.recordChange(tx, actor, {
          action: 'UPDATE',
          entity: 'budgets',
          entityId: departmentId,
          before: { ...label, amount: row.amount },
          after: { ...label, amount },
        });
      }
      return this.read(tx, companyId, year);
    });
  }

  private async read(tx: Tx, companyId: string, wanted?: number): Promise<BudgetYear> {
    const { budgetStartMonth: startMonth } = await this.settings.getInTx(tx, companyId);
    const year = wanted ?? budgetYearOf(dayInDhaka(), startMonth);
    const { from, to } = budgetPeriod(year, startMonth);
    const rows = await budgetUse(tx, companyId, { startMonth, day: to }, { companyId }, {}, true);
    return {
      year,
      from,
      to,
      items: rows.map(({ id, name, budget, spent }) => ({
        departmentId: id,
        department: name,
        amount: budget?.toString() ?? null,
        spent: spent.toString(),
      })),
    };
  }
}
