import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { CompanyJob } from '../../common/company-job.js';
import { dayInDhaka } from '../../common/day.js';
import { DatabaseService } from '../../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { StorageService } from '../storage/storage.service.js';
import { monthBefore, MonthlySummaryService } from './monthly-summary.service.js';

const TIMEOUT_MS = 120_000;
/** A server that was off on the first still sends it. Later in the month it would be old news. */
const LAST_DAY = 7;

/** FR-39: sends the PDF of last month to the addresses in the rules of the company. */
@Injectable()
export class MonthlySummaryJob extends CompanyJob {
  constructor(
    db: DatabaseService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly summary: MonthlySummaryService,
    private readonly storage: StorageService,
  ) {
    super(db);
  }

  protected runFor(companyId: string) {
    return this.sendFor(companyId);
  }

  async sendFor(companyId: string, now = new Date()): Promise<string | undefined> {
    const today = dayInDhaka(now);
    if (!this.notifications.canMail || Number(today.slice(8)) > LAST_DAY) return undefined;
    const month = monthBefore(today.slice(0, 7));
    const sent = await this.db.forCompany(
      companyId,
      async (tx) => {
        const { summaryEmails } = await this.settings.getInTx(tx, companyId);
        const emails = summaryEmails.split(', ').filter(Boolean);
        if (emails.length === 0) return 0;
        const onceKey = (email: string) => `summary:${month}:${email}`;
        const done = await tx.notification.findMany({
          where: { companyId, onceKey: { in: emails.map(onceKey) } },
          select: { onceKey: true },
        });
        const missing = emails.filter(
          (email) => !done.some((row) => row.onceKey === onceKey(email)),
        );
        if (missing.length === 0) return 0;

        const company = await tx.company.findUniqueOrThrow({
          where: { id: companyId },
          select: { id: true, code: true, name: true },
        });
        const users = await tx.user.findMany({
          where: { companyId, email: { in: missing } },
          select: { email: true, locale: true },
        });
        const localeOf = (email: string) =>
          users.find((user) => user.email === email)?.locale ?? 'en';
        for (const locale of new Set(missing.map(localeOf))) {
          const key = `${companyId}/summaries/${month}-${randomUUID()}.pdf`;
          await this.storage.save(key, await this.summary.forCompany(tx, company, month, locale));
          for (const email of missing.filter((item) => localeOf(item) === locale)) {
            await this.notifications.mailTo(
              tx,
              companyId,
              { email, locale },
              'SUMMARY',
              { company: company.name, month },
              {
                once: onceKey(email),
                path: '/reports',
                file: { name: `summary-${month}.pdf`, key },
              },
            );
          }
        }
        return missing.length;
      },
      { timeoutMs: TIMEOUT_MS },
    );
    return sent > 0 ? `summary of ${month} for ${sent} addresses` : undefined;
  }
}
