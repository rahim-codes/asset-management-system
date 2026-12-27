import {
  ASSET_STATUSES,
  canManageTickets,
  type AssetStatus,
  type Dashboard,
  type PermissionKey,
  type ReplaceCandidate,
  type SessionUser,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { dayInDhaka, startOfDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { assetScope } from '../assets/asset-scope.js';
import { SettingsService } from '../settings/settings.service.js';
import { ReportsService } from './reports.service.js';
import { ticketScope } from '../tickets/ticket-scope.js';
import { adviceFor, costByAsset, sumOf } from './repair-costs.js';

const MONTHS = 6;
const MAX_CANDIDATES = 5;
const MAX_ROWS = 6;
const NO_FILTER = {
  from: null,
  to: null,
  branchId: null,
  departmentId: null,
  categoryId: null,
};

/** The last months as 2026-07, oldest first. */
function lastMonths(count: number): string[] {
  const [year, month] = dayInDhaka().split('-').map(Number) as [number, number];
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, month - count + index, 1)).toISOString().slice(0, 7),
  );
}

/** Numbers that need the whole company. Tickets, parts and gate passes have their own lists. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly db: DatabaseService,
    private readonly settings: SettingsService,
    private readonly reports: ReportsService,
  ) {}

  find(user: SessionUser): Promise<Dashboard> {
    const may = (permission: PermissionKey) => user.permissions.includes(permission);
    // "All assets" of a user who sees only their own would tell nothing.
    const seesAssets = may('assets.view') && user.role.dataScope !== 'OWN';
    const seesCosts = may('service_reports.view') && user.role.dataScope !== 'OWN';
    return this.db.forCompany(user.company.id, async (tx) => ({
      assets: seesAssets ? await this.assets(tx, user) : null,
      repairCosts: seesCosts ? await this.repairCosts(tx, user) : null,
      replace: seesAssets && seesCosts ? await this.replace(tx, user) : null,
      budgets: seesCosts && may('reports.view') ? await this.budgets(tx, user) : null,
      technicians:
        canManageTickets(user) && may('reports.view') ? await this.technicians(tx, user) : null,
      ticketsToday: may('tickets.view') ? await this.ticketsToday(tx, user) : null,
    }));
  }

  private async assets(tx: Tx, user: SessionUser): Promise<Dashboard['assets']> {
    const groups = await tx.asset.groupBy({
      by: ['departmentId', 'status'],
      where: await assetScope(tx, user),
      _count: true,
      _sum: { purchasePrice: true },
    });
    const names = await tx.department.findMany({
      where: { companyId: user.company.id },
      select: { id: true, name: true },
    });
    const count = (rows: typeof groups, status?: AssetStatus) =>
      rows
        .filter((row) => !status || row.status === status)
        .reduce((sum, { _count }) => sum + _count, 0);
    const value = (rows: typeof groups) => sumOf(rows, ({ _sum }) => _sum.purchasePrice).toString();
    return {
      total: count(groups),
      value: value(groups),
      statusCounts: Object.fromEntries(
        ASSET_STATUSES.map((status) => [status, count(groups, status)]),
      ) as Record<AssetStatus, number>,
      departments: [...Map.groupBy(groups, ({ departmentId }) => departmentId)]
        .map(([id, rows]) => ({
          id,
          name: names.find((row) => row.id === id)!.name,
          total: count(rows),
          active: count(rows, 'ACTIVE'),
          underRepair: count(rows, 'UNDER_REPAIR'),
          scrapped: count(rows, 'SCRAPPED'),
          value: value(rows),
        }))
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    };
  }

  private async repairCosts(tx: Tx, user: SessionUser): Promise<Dashboard['repairCosts']> {
    const months = lastMonths(MONTHS);
    const reports = await tx.serviceReport.findMany({
      where: {
        companyId: user.company.id,
        finishedAt: { gte: startOfDay(`${months[0]}-01`) },
        ticket: await ticketScope(tx, user),
      },
      select: { totalCost: true, finishedAt: true },
    });
    const byMonth = Map.groupBy(reports, ({ finishedAt }) => dayInDhaka(finishedAt!).slice(0, 7));
    return months.map((month) => ({
      month,
      cost: sumOf(byMonth.get(month) ?? [], ({ totalCost }) => totalCost).toString(),
    }));
  }

  /** FR-29: the assets over one of the limits, the most expensive ones first. */
  private async replace(tx: Tx, user: SessionUser): Promise<ReplaceCandidate[]> {
    const companyId = user.company.id;
    const where: Prisma.AssetWhereInput = {
      AND: [await assetScope(tx, user), { status: { not: 'SCRAPPED' } }],
    };
    const settings = await this.settings.getInTx(tx, companyId);
    const costs = await costByAsset(tx, companyId, where);
    const assets = await tx.asset.findMany({
      where: { companyId, id: { in: [...costs.keys()] } },
      select: { id: true, assetCode: true, name: true, purchasePrice: true },
    });
    return assets
      .map(({ id, assetCode, name, purchasePrice }) => {
        const cost = costs.get(id)!;
        return {
          assetCode,
          name,
          repairs: cost.repairs,
          ...adviceFor(purchasePrice, cost, settings),
        };
      })
      .filter(({ advice }) => advice === 'REPLACE')
      .sort((a, b) => (b.costPercent ?? 0) - (a.costPercent ?? 0) || b.repairs - a.repairs)
      .slice(0, MAX_CANDIDATES)
      .map(({ assetCode, name, costPercent, repairs }) => ({
        assetCode,
        name,
        costPercent,
        repairs,
      }));
  }

  /** FR-40. Departments without a budget are in the report only. */
  private async budgets(tx: Tx, user: SessionUser): Promise<Dashboard['budgets']> {
    const [report] = await this.reports.results(tx, user, ['budget'], NO_FILTER);
    return report!.result.rows
      .filter(({ budget }) => budget !== null)
      .slice(0, MAX_ROWS)
      .map(({ id, department, budget, repairCost, usedShare }) => ({
        id,
        department: String(department),
        budget: String(budget),
        spent: String(repairCost),
        percent: usedShare as number | null,
      }));
  }

  private async technicians(tx: Tx, user: SessionUser): Promise<Dashboard['technicians']> {
    const from = `${dayInDhaka().slice(0, 7)}-01`;
    const [report] = await this.reports.results(tx, user, ['technicians'], { ...NO_FILTER, from });
    return report!.result.rows
      .filter(({ jobs }) => Number(jobs) > 0)
      .slice(0, MAX_ROWS)
      .map(({ id, technician, jobs, inTimeShare, averageHours }) => ({
        id,
        name: String(technician),
        jobs: Number(jobs),
        inTimeShare: inTimeShare as number | null,
        averageHours: averageHours as number | null,
      }));
  }

  private async ticketsToday(tx: Tx, user: SessionUser): Promise<Dashboard['ticketsToday']> {
    const scope = await ticketScope(tx, user);
    const today = { gte: startOfDay(dayInDhaka()) };
    return {
      opened: await tx.ticket.count({ where: { AND: [scope, { createdAt: today }] } }),
      closed: await tx.ticket.count({ where: { AND: [scope, { closedAt: today }] } }),
    };
  }
}
