import { Injectable } from '@nestjs/common';
import { CompanyJob } from '../../common/company-job.js';
import { DatabaseService } from '../../database/database.service.js';
import { SchedulesService } from './schedules.service.js';

@Injectable()
export class MaintenanceJob extends CompanyJob {
  constructor(
    db: DatabaseService,
    private readonly schedules: SchedulesService,
  ) {
    super(db);
  }

  protected async runFor(companyId: string) {
    const opened = await this.schedules.openDueTickets(companyId);
    return opened.length > 0 ? `servicing tickets ${opened.join(', ')}` : undefined;
  }
}
