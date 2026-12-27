import {
  reportExportSchema,
  reportFilterSchema,
  reportKeySchema,
  summaryQuerySchema,
  type ReportExport,
  type ReportFilter,
  type ReportKey,
  type SessionUser,
  type SummaryQuery,
} from '@ams/shared';
import { Controller, Get, Param, Query, StreamableFile } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { dayInDhaka } from '../../common/day.js';
import { XLSX_TYPE } from '../../common/excel.js';
import { ZodPipe } from '../../common/zod.js';
import { CurrentUser, SignedIn } from '../auth/access.decorators.js';
import { DashboardService } from './dashboard.service.js';
import { MonthlySummaryService } from './monthly-summary.service.js';
import { ReportsService } from './reports.service.js';

@ApiTags('Reports')
@Controller()
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly dashboard: DashboardService,
    private readonly summary: MonthlySummaryService,
  ) {}

  /** Everybody has a dashboard. The service leaves out what the user may not see. */
  @SignedIn()
  @Get('dashboard')
  findDashboard(@CurrentUser() user: SessionUser) {
    return this.dashboard.find(user);
  }

  /** The permission depends on the report, so the service checks it. */
  @SignedIn()
  @Get('reports/export')
  async export(
    @CurrentUser() user: SessionUser,
    @Query(new ZodPipe(reportExportSchema)) query: ReportExport,
  ) {
    const name = query.reports.length === 1 ? query.reports[0] : 'reports';
    return new StreamableFile(await this.reports.export(user, query), {
      type: XLSX_TYPE,
      disposition: `attachment; filename="${name}-${dayInDhaka()}.xlsx"`,
    });
  }

  /** Needs the print permission of every report in it. The service checks that. */
  @SignedIn()
  @Get('reports/monthly-summary')
  async findSummary(
    @CurrentUser() user: SessionUser,
    @Query(new ZodPipe(summaryQuerySchema)) { month }: SummaryQuery,
  ) {
    return new StreamableFile(await this.summary.forUser(user, month), {
      type: 'application/pdf',
      disposition: `attachment; filename="summary-${month}.pdf"`,
    });
  }

  @SignedIn()
  @Get('reports/:key')
  run(
    @CurrentUser() user: SessionUser,
    @Param('key', new ZodPipe(reportKeySchema)) key: ReportKey,
    @Query(new ZodPipe(reportFilterSchema)) filter: ReportFilter,
  ) {
    return this.reports.run(user, key, filter);
  }
}
