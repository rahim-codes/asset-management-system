import { Module } from '@nestjs/common';
import { AssetControlModule } from '../asset-control/asset-control.module.js';
import { GatePassModule } from '../gate-pass/gate-pass.module.js';
import { LicensesModule } from '../licenses/licenses.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { MaintenanceModule } from '../maintenance/maintenance.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { RequisitionsModule } from '../requisitions/requisitions.module.js';
import { StockModule } from '../stock/stock.module.js';
import { AlertsController } from './alerts.controller.js';
import { AlertsService } from './alerts.service.js';
import { DailyAlertJob } from './daily-alert.job.js';

@Module({
  imports: [
    AssetControlModule,
    AuthModule,
    GatePassModule,
    LicensesModule,
    MaintenanceModule,
    NotificationsModule,
    RequisitionsModule,
    StockModule,
  ],
  controllers: [AlertsController],
  providers: [AlertsService, DailyAlertJob],
})
export class AlertsModule {}
