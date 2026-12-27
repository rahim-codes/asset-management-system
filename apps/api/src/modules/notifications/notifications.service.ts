import type { PermissionKey, SessionUser } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import type { Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { departmentIdsOf } from '../assets/asset-scope.js';
import { SessionUserService } from '../auth/session-user.service.js';
import { ALERT_TEXTS, type AlertEvent, type AlertFacts } from './alert-texts.js';
import { MailChannel } from './mail.channel.js';
import { TelegramChannel } from './telegram.channel.js';

interface Extra {
  /** Page to open, such as /tickets/TKT-00012. */
  path?: string;
  /** The same key never goes out twice to the same person. */
  once?: string;
  file?: { name: string; key: string };
}

const MAX_SUBJECT = 200;
const MAX_BODY = 4000;

/**
 * FR-38. Puts alerts in the list of what must be sent, in the transaction of the caller. The
 * NotificationJob sends them.
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly sessions: SessionUserService,
    private readonly mail: MailChannel,
    private readonly telegram: TelegramChannel,
  ) {}

  /** False on a server without mail and Telegram. Then nothing has to be looked up. */
  get isReady(): boolean {
    return this.mail.isReady || this.telegram.isReady;
  }

  get canMail(): boolean {
    return this.mail.isReady;
  }

  /** Who may do this for one of these departments. Who only sees own things is not asked. */
  async whoMay(
    tx: Tx,
    companyId: string,
    permission: PermissionKey,
    departmentIds: string[],
  ): Promise<string[]> {
    if (!this.isReady) return [];
    const found: string[] = [];
    for (const user of await this.sessions.listInTx(tx, companyId)) {
      if (!user.permissions.includes(permission)) continue;
      if (await this.looksAfter(tx, user, departmentIds)) found.push(user.id);
    }
    return found;
  }

  private async looksAfter(tx: Tx, user: SessionUser, departmentIds: string[]): Promise<boolean> {
    if (user.role.dataScope !== 'DEPARTMENT') return user.role.dataScope === 'ALL';
    const own = await departmentIdsOf(tx, user);
    return departmentIds.some((id) => own.includes(id));
  }

  async tell<E extends AlertEvent>(
    tx: Tx,
    companyId: string,
    userIds: (string | null | undefined)[],
    event: E,
    facts: AlertFacts[E],
    extra: Extra = {},
  ): Promise<void> {
    const ids = [...new Set(userIds.filter((id) => typeof id === 'string'))];
    if (!this.isReady || ids.length === 0) return;
    const users = await tx.user.findMany({
      where: { companyId, id: { in: ids }, isActive: true },
      select: { id: true, email: true, emailAlerts: true, telegramChatId: true, locale: true },
    });
    const rows = users.flatMap((user) => {
      const text = this.write(companyId, event, facts, user.locale, extra);
      const list: Prisma.NotificationCreateManyInput[] = [];
      const add = (channel: 'EMAIL' | 'TELEGRAM', recipient: string) =>
        list.push({
          ...text,
          userId: user.id,
          channel,
          recipient,
          onceKey: extra.once && `${extra.once}:${channel}:${user.id}`,
        });
      if (this.mail.isReady && user.emailAlerts && user.email) add('EMAIL', user.email);
      if (this.telegram.isReady && user.telegramChatId) add('TELEGRAM', user.telegramChatId);
      return list;
    });
    await tx.notification.createMany({ data: rows, skipDuplicates: true });
  }

  /** An address of the settings. It may belong to somebody without a login. */
  async mailTo<E extends AlertEvent>(
    tx: Tx,
    companyId: string,
    address: { email: string; locale: 'en' | 'bn' },
    event: E,
    facts: AlertFacts[E],
    extra: Extra & { once: string },
  ): Promise<void> {
    await tx.notification.createMany({
      data: {
        ...this.write(companyId, event, facts, address.locale, extra),
        channel: 'EMAIL',
        recipient: address.email,
        onceKey: extra.once,
      },
      skipDuplicates: true,
    });
  }

  private write<E extends AlertEvent>(
    companyId: string,
    event: E,
    facts: AlertFacts[E],
    locale: 'en' | 'bn',
    { path, file }: Extra,
  ) {
    const { subject, lines } = ALERT_TEXTS[locale][event](facts);
    return {
      companyId,
      // One line: a line break in a subject could start another header.
      subject: subject.replace(/\s+/g, ' ').slice(0, MAX_SUBJECT),
      body: lines.filter(Boolean).join('\n').slice(0, MAX_BODY),
      path,
      fileName: file?.name,
      fileKey: file?.key,
    };
  }
}
