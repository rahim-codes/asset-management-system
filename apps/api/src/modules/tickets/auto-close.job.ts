import { Injectable } from '@nestjs/common';
import { CompanyJob } from '../../common/company-job.js';
import { DatabaseService } from '../../database/database.service.js';
import { TicketWorkflowService } from './ticket-workflow.service.js';

/** Closes resolved tickets nobody answered. Each one is locked and checked again before that. */
@Injectable()
export class AutoCloseJob extends CompanyJob {
  constructor(
    db: DatabaseService,
    private readonly workflow: TicketWorkflowService,
  ) {
    super(db);
  }

  protected async runFor(companyId: string) {
    const closed = await this.workflow.autoClose(companyId);
    return closed > 0 ? `closed ${closed} old tickets` : undefined;
  }
}
