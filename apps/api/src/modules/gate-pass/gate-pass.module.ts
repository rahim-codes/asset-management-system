import { Module } from '@nestjs/common';
import { MasterModule } from '../master/master.module.js';
import { TicketsModule } from '../tickets/tickets.module.js';
import { GatePassController, VendorRepairController } from './gate-pass.controller.js';
import { GatePassesService } from './gate-passes.service.js';
import { VendorRepairsService } from './vendor-repairs.service.js';

@Module({
  imports: [MasterModule, TicketsModule],
  controllers: [GatePassController, VendorRepairController],
  providers: [GatePassesService, VendorRepairsService],
  exports: [GatePassesService, VendorRepairsService],
})
export class GatePassModule {}
