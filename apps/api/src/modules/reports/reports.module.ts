import { Module } from '@nestjs/common';
import { GatePassModule } from '../gate-pass/gate-pass.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { DashboardService } from './dashboard.service.js';
import { MonthlySummaryJob } from './monthly-summary.job.js';
import { MonthlySummaryService } from './monthly-summary.service.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [GatePassModule, NotificationsModule, SettingsModule, StorageModule],
  controllers: [ReportsController],
  providers: [ReportsService, DashboardService, MonthlySummaryService, MonthlySummaryJob],
})
export class ReportsModule {}
