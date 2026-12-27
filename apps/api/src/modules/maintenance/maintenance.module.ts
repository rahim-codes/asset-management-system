import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { TicketsModule } from '../tickets/tickets.module.js';
import { ExpiryService } from './expiry.service.js';
import { MaintenanceController } from './maintenance.controller.js';
import { MaintenanceJob } from './maintenance.job.js';
import { SchedulesService } from './schedules.service.js';

@Module({
  imports: [AssetsModule, SettingsModule, TicketsModule],
  controllers: [MaintenanceController],
  providers: [SchedulesService, ExpiryService, MaintenanceJob],
  exports: [ExpiryService],
})
export class MaintenanceModule {}
