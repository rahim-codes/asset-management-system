import { Injectable } from '@nestjs/common';
import { CompanyJob } from '../../common/company-job.js';
import { env } from '../../config/env.js';
import { DatabaseService } from '../../database/database.service.js';
import type { Notification } from '../../generated/prisma/client.js';
import { StorageService } from '../storage/storage.service.js';
import { MailChannel } from './mail.channel.js';
import { PushChannel } from './push.channel.js';
import { ChatIsGone, TelegramChannel } from './telegram.channel.js';

const HALF_A_MINUTE = 30_000;
const BATCH = 20;
const MAX_ATTEMPTS = 5;
/** An alert of last week helps nobody, for example after a long time without a mail server. */
const MAX_AGE_MS = 2 * 86_400_000;

/** Sends what NotificationsService saved. */
@Injectable()
export class NotificationJob extends CompanyJob {
  constructor(
    db: DatabaseService,
    private readonly mail: MailChannel,
    private readonly telegram: TelegramChannel,
    private readonly push: PushChannel,
    private readonly storage: StorageService,
  ) {
    super(db, HALF_A_MINUTE);
  }

  protected async runFor(companyId: string) {
    const channels = [
      ...(this.mail.isReady ? (['EMAIL'] as const) : []),
      ...(this.telegram.isReady ? (['TELEGRAM'] as const) : []),
      'APP' as const,
    ];
    let sent = 0;
    let failed = 0;
    for (;;) {
      const batch = await this.claim(companyId, channels);
      for (const item of batch) {
        if (await this.deliver(item)) sent += 1;
        else failed += 1;
      }
      if (batch.length < BATCH) break;
    }
    return sent + failed > 0 ? `alerts: ${sent} sent, ${failed} failed` : undefined;
  }

  /** Moves the next try forward before sending, so no other server takes the same ones. */
  private claim(companyId: string, channels: Notification['channel'][]) {
    return this.db.forCompany(companyId, async (tx) => {
      await tx.notification.updateMany({
        where: {
          companyId,
          status: 'PENDING',
          createdAt: { lt: new Date(Date.now() - MAX_AGE_MS) },
        },
        data: { status: 'FAILED', lastError: 'Too old to send.' },
      });
      const rows = await tx.$queryRaw<{ id: string }[]>`
        UPDATE notifications
        SET attempts = attempts + 1, send_after = now() + (attempts + 1) * interval '5 minutes'
        WHERE company_id = ${companyId}::uuid AND id IN (
          SELECT id FROM notifications
          WHERE company_id = ${companyId}::uuid AND status = 'PENDING' AND send_after <= now()
            AND channel::text = ANY(${channels})
          ORDER BY created_at
          LIMIT ${BATCH}
          FOR UPDATE SKIP LOCKED
        )
        RETURNING id`;
      return tx.notification.findMany({
        where: { companyId, id: { in: rows.map(({ id }) => id) } },
        orderBy: { createdAt: 'asc' },
      });
    });
  }

  private async deliver(item: Notification): Promise<boolean> {
    const { id, companyId, userId, attempts } = item;
    try {
      await this.send(item);
      await this.db.forCompany(companyId, (tx) =>
        tx.notification.updateMany({
          where: { companyId, id },
          data: { status: 'SENT', sentAt: new Date(), lastError: null },
        }),
      );
      return true;
    } catch (error) {
      const isGone = error instanceof ChatIsGone;
      const lastError = error instanceof Error ? error.message.slice(0, 300) : 'Unknown error';
      await this.db.forCompany(companyId, async (tx) => {
        await tx.notification.updateMany({
          where: { companyId, id },
          data: { lastError, status: isGone || attempts >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING' },
        });
        if (isGone && userId) {
          await tx.user.updateMany({
            where: { companyId, id: userId, telegramChatId: item.recipient },
            data: { telegramChatId: null },
          });
        }
      });
      return false;
    }
  }

  /** To every phone where the user is still signed in. */
  private async sendToPhones({ companyId, userId, subject, body, path }: Notification) {
    const devices = await this.db.forCompany(companyId, async (tx) => {
      const sessions = await tx.refreshToken.findMany({
        where: { companyId, userId: userId!, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { familyId: true },
        distinct: ['familyId'],
      });
      return tx.mobileDevice.findMany({
        where: {
          companyId,
          userId: userId!,
          sessionId: { in: sessions.map(({ familyId }) => familyId) },
        },
      });
    });
    if (devices.length === 0) return;
    const gone = await this.push.send(
      devices.map(({ pushToken }) => pushToken),
      { title: subject, body, path },
    );
    if (gone.length === 0) return;
    await this.db.forCompany(companyId, (tx) =>
      tx.mobileDevice.deleteMany({ where: { companyId, pushToken: { in: gone } } }),
    );
  }

  private async send(item: Notification) {
    const { channel, recipient, subject, body, path, fileKey, fileName } = item;
    if (channel === 'APP') {
      await this.sendToPhones(item);
      return;
    }
    const link = path && `${env.WEB_ORIGINS[0]}${path}`;
    const text = [body, link].filter(Boolean).join('\n\n');
    if (channel === 'TELEGRAM') {
      await this.telegram.send(recipient, `${subject}\n\n${text}`);
      return;
    }
    await this.mail.send({
      to: recipient,
      subject,
      text,
      file:
        fileKey && fileName
          ? { name: fileName, content: await this.storage.open(fileKey) }
          : undefined,
    });
  }
}
