import {
  ALL_PERMISSIONS,
  type Locale,
  type ReportFilter,
  type ReportKey,
  type ReportResult,
  type SessionUser,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { dayInDhaka, endOfDay, startOfDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import { assetScope } from '../assets/asset-scope.js';
import { overdueTickets, ticketScope } from '../tickets/ticket-scope.js';
import { drawSummary } from './monthly-summary.pdf.js';
import { assertMay, ReportsService } from './reports.service.js';
import { sumOf } from './repair-costs.js';

const TIMEOUT_MS = 60_000;
const NOBODY = '00000000-0000-0000-0000-000000000000';

export const SUMMARY_REPORTS = [
  'department-costs',
  'budget',
  'breakdowns',
  'problems',
  'technicians',
  'parts',
] as const satisfies ReportKey[];
export type SummaryReport = (typeof SUMMARY_REPORTS)[number];

export interface MonthlySummary {
  company: string;
  month: string;
  locale: Locale;
  numbers: {
    opened: number;
    closed: number;
    /** Open now, not at the end of the month: old states are not kept. */
    overdue: number;
    inTimePercent: number | null;
    repairCost: string;
    repairCostBefore: string;
    assets: number;
    assetValue: string;
  };
  reports: Record<SummaryReport, ReportResult>;
}

/** The first and the last day of 2026-11. */
export function daysOf(month: string): { from: string; to: string } {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return {
    from: `${month}-01`,
    to: new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10),
  };
}

export const monthBefore = (month: string): string => {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7);
};

/** FR-39: one month of the company on paper, for people who do not open the app. */
@Injectable()
export class MonthlySummaryService {
  constructor(
    private readonly db: DatabaseService,
    private readonly reports: ReportsService,
  ) {}

  /** For a user, with only what this user may see. */
  async forUser(user: SessionUser, month: string): Promise<Buffer> {
    if (month > dayInDhaka().slice(0, 7)) {
      throw new AppException('VALIDATION_FAILED', { month: 'in the future' });
    }
    for (const key of SUMMARY_REPORTS) assertMay(user, key, 'print');
    return drawSummary(
      await this.db.forCompany(user.company.id, (tx) => this.collect(tx, user, month), {
        timeoutMs: TIMEOUT_MS,
      }),
    );
  }

  /** For the management: the whole company. */
  async forCompany(
    tx: Tx,
    company: SessionUser['company'],
    month: string,
    locale: Locale,
  ): Promise<Buffer> {
    const everybody: SessionUser = {
      id: NOBODY,
      name: company.name,
      email: null,
      phone: null,
      locale,
      theme: 'light',
      mustChangePassword: false,
      company,
      role: { id: NOBODY, key: null, name: '', dataScope: 'ALL' },
      permissions: [...ALL_PERMISSIONS],
    };
    return drawSummary(await this.collect(tx, everybody, month));
  }

  private async collect(tx: Tx, user: SessionUser, month: string): Promise<MonthlySummary> {
    const days = daysOf(month);
    const place = { branchId: null, departmentId: null, categoryId: null };
    const filter: ReportFilter = { ...days, ...place };
    const results = await this.reports.results(tx, user, [...SUMMARY_REPORTS], filter);
    const reports = Object.fromEntries(
      results.map(({ key, result }) => [key, result]),
    ) as MonthlySummary['reports'];

    const tickets = await ticketScope(tx, user);
    const during = ({ from, to }: typeof days) => ({ gte: startOfDay(from), lte: endOfDay(to) });
    const costBefore = await tx.serviceReport.aggregate({
      where: {
        companyId: user.company.id,
        finishedAt: during(daysOf(monthBefore(month))),
        ticket: tickets,
      },
      _sum: { totalCost: true },
    });
    const assets = await tx.asset.findMany({
      where: { AND: [await assetScope(tx, user), { status: { not: 'SCRAPPED' } }] },
      select: { purchasePrice: true },
    });
    const count = (where: object) => tx.ticket.count({ where: { AND: [tickets, where] } });
    const { jobs, inTime } = reports.technicians.sums;
    return {
      company: user.company.name,
      month,
      locale: user.locale,
      numbers: {
        opened: await count({ createdAt: during(days) }),
        closed: await count({ closedAt: during(days) }),
        overdue: await count(overdueTickets(tx)),
        inTimePercent: jobs ? Math.round((Number(inTime) / Number(jobs)) * 100) : null,
        repairCost: String(reports['department-costs'].sums.repairCost ?? 0),
        repairCostBefore: costBefore._sum.totalCost?.toString() ?? '0',
        assets: assets.length,
        assetValue: sumOf(assets, ({ purchasePrice }) => purchasePrice).toString(),
      },
      reports,
    };
  }
}
