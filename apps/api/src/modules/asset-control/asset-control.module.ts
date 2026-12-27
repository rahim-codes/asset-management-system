import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import {
  ClearanceController,
  ScrapsController,
  StandbyController,
  TransfersController,
} from './asset-control.controller.js';
import { AssetMovesService } from './asset-moves.service.js';
import { ClearanceService } from './clearance.service.js';
import { LoansService } from './loans.service.js';
import { ScrapsService } from './scraps.service.js';
import { TransfersService } from './transfers.service.js';

/** What happens to an asset between the purchase and the end, apart from repairs. */
@Module({
  imports: [AssetsModule, NotificationsModule],
  controllers: [TransfersController, ClearanceController, StandbyController, ScrapsController],
  providers: [AssetMovesService, TransfersService, ClearanceService, LoansService, ScrapsService],
  exports: [AssetMovesService, TransfersService, LoansService, ScrapsService],
})
export class AssetControlModule {}
