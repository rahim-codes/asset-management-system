import { randomBytes } from 'node:crypto';
import {
  ALERT_CHANNELS,
  type AlertChannel,
  type AlertSettingsInput,
  type AppAlerts,
  type MyAlerts,
  type SessionUser,
  type TelegramLink,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { CryptoService } from '../../common/crypto.service.js';
import { DatabaseService } from '../../database/database.service.js';
import { MailChannel } from './mail.channel.js';
import { NotificationsService } from './notifications.service.js';
import { TelegramChannel } from './telegram.channel.js';

const LINK_MINUTES = 15;
const RECENT = 10;
/** Older ones help nobody on a phone. */
const IN_APP = 50;
const UUID_BYTES = 16;

const toUuid = (bytes: Buffer) =>
  bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');

/** Where the alerts of one user go. */
@Injectable()
export class MyAlertsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly crypto: CryptoService,
    private readonly mail: MailChannel,
    private readonly telegram: TelegramChannel,
    private readonly notifications: NotificationsService,
  ) {}

  find({ id, company }: SessionUser): Promise<MyAlerts> {
    const companyId = company.id;
    return this.db.forCompany(companyId, async (tx) => {
      const user = await tx.user.findUniqueOrThrow({ where: { companyId_id: { companyId, id } } });
      const recent = await tx.notification.findMany({
        where: { companyId, userId: id, channel: { in: [...ALERT_CHANNELS] } },
        select: { id: true, channel: true, subject: true, status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: RECENT,
      });
      return {
        email: { isReady: this.mail.isReady, address: user.email, isOn: user.emailAlerts },
        telegram: { isReady: this.telegram.isReady, isConnected: user.telegramChatId !== null },
        recent: recent.map((row) => ({
          ...row,
          channel: row.channel as AlertChannel,
          createdAt: row.createdAt.toISOString(),
        })),
      };
    });
  }

  /** MB-09: the list in the mobile app. */
  findForApp({ id, company }: SessionUser): Promise<AppAlerts> {
    const where = { companyId: company.id, userId: id, channel: 'APP' as const };
    return this.db.forCompany(company.id, async (tx) => {
      const rows = await tx.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: IN_APP,
      });
      return {
        unread: await tx.notification.count({ where: { ...where, readAt: null } }),
        items: rows.map(({ id, subject, body, path, readAt, createdAt }) => ({
          id,
          subject,
          body,
          path,
          isRead: readAt !== null,
          createdAt: createdAt.toISOString(),
        })),
      };
    });
  }

  async markRead({ id, company }: SessionUser): Promise<void> {
    await this.db.forCompany(company.id, (tx) =>
      tx.notification.updateMany({
        where: { companyId: company.id, userId: id, channel: 'APP', readAt: null },
        data: { readAt: new Date() },
      }),
    );
  }

  /** The phone calls this after each start. The next user of the same phone takes it over. */
  async saveDevice({ id, company }: SessionUser, sessionId: string, pushToken: string) {
    const owner = { userId: id, sessionId };
    await this.db.forCompany(company.id, (tx) =>
      tx.mobileDevice.upsert({
        where: { companyId_pushToken: { companyId: company.id, pushToken } },
        create: { ...owner, companyId: company.id, pushToken },
        update: owner,
      }),
    );
  }

  async update({ id, company }: SessionUser, { emailAlerts }: AlertSettingsInput): Promise<void> {
    await this.change(company.id, id, { emailAlerts });
  }

  async disconnectTelegram({ id, company }: SessionUser): Promise<void> {
    await this.change(company.id, id, {
      telegramChatId: null,
      telegramLinkHash: null,
      telegramLinkEndsAt: null,
    });
  }

  /**
   * The bot serves every company, so the token starts with the company. Telegram gives it back when
   * the user presses Start.
   */
  async createTelegramLink({ id, company }: SessionUser): Promise<TelegramLink> {
    if (!this.telegram.isReady) throw new AppException('NOT_POSSIBLE_NOW');
    const companyBytes = Buffer.from(company.id.replaceAll('-', ''), 'hex');
    const token = Buffer.concat([companyBytes, randomBytes(UUID_BYTES)]).toString('base64url');
    const url = `https://t.me/${await this.telegram.getBotName()}?start=${token}`;
    await this.change(company.id, id, {
      telegramLinkHash: this.crypto.sha256(token),
      telegramLinkEndsAt: new Date(Date.now() + LINK_MINUTES * 60_000),
    });
    return { url };
  }

  /** Returns the locale of the user, or null when the token is wrong, old or used. */
  async connectTelegram(token: string, chatId: string): Promise<'en' | 'bn' | null> {
    const bytes = Buffer.from(token, 'base64url');
    if (bytes.length !== 2 * UUID_BYTES) return null;
    const companyId = toUuid(bytes.subarray(0, UUID_BYTES));
    return this.db.forCompany(companyId, async (tx) => {
      const where = {
        companyId,
        isActive: true,
        telegramLinkHash: this.crypto.sha256(token),
        telegramLinkEndsAt: { gt: new Date() },
      };
      const user = await tx.user.findFirst({ where, select: { id: true, locale: true } });
      if (!user) return null;
      const { count } = await tx.user.updateMany({
        where: { ...where, id: user.id },
        data: { telegramChatId: chatId, telegramLinkHash: null, telegramLinkEndsAt: null },
      });
      return count > 0 ? user.locale : null;
    });
  }

  async sendTest({ id, company }: SessionUser): Promise<void> {
    if (!this.notifications.canSendOut) throw new AppException('NOT_POSSIBLE_NOW');
    await this.db.forCompany(company.id, (tx) =>
      this.notifications.tell(tx, company.id, [id], 'TEST', {}, { path: '/my-alerts' }),
    );
  }

  private change(companyId: string, id: string, data: object) {
    return this.db.forCompany(companyId, (tx) =>
      tx.user.updateMany({ where: { companyId, id }, data }),
    );
  }
}
