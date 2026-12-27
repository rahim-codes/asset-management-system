import { Module } from '@nestjs/common';
import { AssetControlModule } from '../asset-control/asset-control.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { RequisitionsController } from './requisitions.controller.js';
import { RequisitionsService } from './requisitions.service.js';

@Module({
  imports: [AssetControlModule, NotificationsModule],
  controllers: [RequisitionsController],
  providers: [RequisitionsService],
  exports: [RequisitionsService],
})
export class RequisitionsModule {}
