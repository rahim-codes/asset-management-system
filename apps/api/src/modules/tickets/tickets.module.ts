import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { StockModule } from '../stock/stock.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { AssetRepairsService } from './asset-repairs.service.js';
import { AutoCloseJob } from './auto-close.job.js';
import { ServiceReportsController } from './service-reports.controller.js';
import { ServiceReportsService } from './service-reports.service.js';
import { SolutionsService } from './solutions.service.js';
import { TicketAlertsService } from './ticket-alerts.service.js';
import { TicketPhotosService } from './ticket-photos.service.js';
import { TicketWorkflowService } from './ticket-workflow.service.js';
import { TicketsController } from './tickets.controller.js';
import { TicketsService } from './tickets.service.js';

@Module({
  imports: [AssetsModule, NotificationsModule, SettingsModule, StockModule, StorageModule],
  controllers: [TicketsController, ServiceReportsController],
  providers: [
    TicketsService,
    TicketAlertsService,
    SolutionsService,
    TicketWorkflowService,
    ServiceReportsService,
    TicketPhotosService,
    AssetRepairsService,
    AutoCloseJob,
  ],
  exports: [TicketsService, TicketWorkflowService],
})
export class TicketsModule {}
