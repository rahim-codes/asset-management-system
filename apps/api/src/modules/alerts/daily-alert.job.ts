import { canManageTickets, type SessionUser } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { CompanyJob } from '../../common/company-job.js';
import { dayInDhaka, startOfDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import { SessionUserService } from '../auth/session-user.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { overdueTickets, ticketScope } from '../tickets/ticket-scope.js';
import { AlertsService } from './alerts.service.js';

/** Not at night, and not in the afternoon when the server was off in the morning. */
const FROM_HOUR = 8;
const TO_HOUR = 12;
const HOUR = 3_600_000;
const TIMEOUT_MS = 60_000;

/** One message in the morning with all that waits, such as low stock and ending warranties. */
@Injectable()
export class DailyAlertJob extends CompanyJob {
  constructor(
    db: DatabaseService,
    private readonly sessions: SessionUserService,
    private readonly alerts: AlertsService,
    private readonly notifications: NotificationsService,
  ) {
    super(db);
  }

  protected runFor(companyId: string) {
    return this.sendFor(companyId);
  }

  async sendFor(companyId: string, now = new Date()): Promise<undefined> {
    const day = dayInDhaka(now);
    const hour = (now.getTime() - startOfDay(day).getTime()) / HOUR;
    if (!this.notifications.isReady || hour < FROM_HOUR || hour >= TO_HOUR) return;
    const users = await this.db.forCompany(companyId, (tx) =>
      this.sessions.listInTx(tx, companyId),
    );
    // A transaction for each, so a company with many users does not hold one for long.
    for (const user of users) {
      await this.db.forCompany(companyId, (tx) => this.tell(tx, user, day), {
        timeoutMs: TIMEOUT_MS,
      });
    }
  }

  private async tell(tx: Tx, user: SessionUser, day: string): Promise<void> {
    const companyId = user.company.id;
    const once = `daily:${day}`;
    const isDone = await tx.notification.count({
      where: { companyId, userId: user.id, onceKey: { startsWith: once } },
    });
    if (isDone) return;
    const counts = {
      ...(await this.alerts.counts(tx, user)),
      overdueTickets: canManageTickets(user)
        ? await tx.ticket.count({
            where: { AND: [await ticketScope(tx, user), overdueTickets(tx)] },
          })
        : 0,
    };
    if (Object.values(counts).every((count) => count === 0)) return;
    await this.notifications.tell(
      tx,
      companyId,
      [user.id],
      'DAILY',
      { counts },
      {
        once,
        path: '/dashboard',
      },
    );
  }
}
