import { serviceReportsQuerySchema, type ServiceReportsQuery, type SessionUser } from '@ams/shared';
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ZodPipe } from '../../common/zod.js';
import { CurrentUser, RequirePermission } from '../auth/access.decorators.js';
import { AssetRepairsService } from './asset-repairs.service.js';
import { ServiceReportsService } from './service-reports.service.js';
import { TicketsService } from './tickets.service.js';

@ApiTags('Service reports')
@Controller()
export class ServiceReportsController {
  constructor(
    private readonly reports: ServiceReportsService,
    private readonly tickets: TicketsService,
    private readonly repairs: AssetRepairsService,
  ) {}

  @RequirePermission('service_reports.view')
  @Get('service-reports')
  list(
    @CurrentUser() user: SessionUser,
    @Query(new ZodPipe(serviceReportsQuerySchema)) query: ServiceReportsQuery,
  ) {
    return this.reports.list(user, query);
  }

  /** With the whole ticket, because the paper shows both. */
  @RequirePermission('service_reports.view')
  @Get('service-reports/:reportNo')
  find(@CurrentUser() user: SessionUser, @Param('reportNo') reportNo: string) {
    return this.tickets.find(user, { report: { reportNo: reportNo.toUpperCase() } });
  }

  @RequirePermission('assets.view')
  @Get('assets/:id/repairs')
  repairsOf(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.repairs.find(user, id);
  }
}
