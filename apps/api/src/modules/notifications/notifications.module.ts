import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { MailChannel } from './mail.channel.js';
import { MyAlertsController } from './my-alerts.controller.js';
import { MyAlertsService } from './my-alerts.service.js';
import { NotificationJob } from './notification.job.js';
import { NotificationsService } from './notifications.service.js';
import { PushChannel } from './push.channel.js';
import { RequestAlertsService } from './request-alerts.service.js';
import { TelegramChannel } from './telegram.channel.js';
import { TelegramLinkJob } from './telegram-link.job.js';

@Module({
  imports: [AuthModule, StorageModule],
  controllers: [MyAlertsController],
  providers: [
    MailChannel,
    TelegramChannel,
    PushChannel,
    NotificationsService,
    RequestAlertsService,
    NotificationJob,
    MyAlertsService,
    TelegramLinkJob,
  ],
  exports: [NotificationsService, RequestAlertsService],
})
export class NotificationsModule {}
