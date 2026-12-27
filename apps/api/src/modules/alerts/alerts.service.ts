import type { AlertCounts, PermissionKey, SessionUser } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import type { Tx } from '../../database/database.service.js';
import { LoansService } from '../asset-control/loans.service.js';
import { ScrapsService } from '../asset-control/scraps.service.js';
import { TransfersService } from '../asset-control/transfers.service.js';
import { GatePassesService } from '../gate-pass/gate-passes.service.js';
import { LicensesService } from '../licenses/licenses.service.js';
import { ExpiryService } from '../maintenance/expiry.service.js';
import { RequisitionsService } from '../requisitions/requisitions.service.js';
import { StockService } from '../stock/stock.service.js';

/** What waits for a user. */
@Injectable()
export class AlertsService {
  constructor(
    private readonly stock: StockService,
    private readonly passes: GatePassesService,
    private readonly transfers: TransfersService,
    private readonly loans: LoansService,
    private readonly scraps: ScrapsService,
    private readonly expiry: ExpiryService,
    private readonly requisitions: RequisitionsService,
    private readonly licenses: LicensesService,
  ) {}

  async counts(tx: Tx, user: SessionUser): Promise<AlertCounts> {
    const { permissions, company } = user;
    const has = (permission: PermissionKey) => permissions.includes(permission);
    return {
      lowStock: has('parts_stock.view') ? await this.stock.countRunningLow(tx, company.id) : 0,
      lateGatePasses: has('gate_pass.view') ? await this.passes.countLate(tx, user) : 0,
      transfers: has('transfer.view') ? await this.transfers.countWaiting(tx, user) : 0,
      dueStandby: has('transfer.add') ? await this.loans.countDue(tx, user, 'STANDBY') : 0,
      scraps: has('scrap.view') ? await this.scraps.countWaiting(tx, user) : 0,
      expiring: has('maintenance.view') ? await this.expiry.count(tx, user) : 0,
      requisitions: has('requisition.view') ? await this.requisitions.countWaiting(tx, user) : 0,
      dueLoans: has('requisition.edit') ? await this.loans.countDue(tx, user, 'REQUEST') : 0,
      licenses: has('licenses.view') ? await this.licenses.countEnding(tx, company.id) : 0,
    };
  }
}
