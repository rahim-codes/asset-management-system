import {
  MAX_REPORT_DAYS,
  type AssetStatus,
  type CompanySettings,
  type ReportFilter,
  type ReportKey,
  type ReportRow,
  type SessionUser,
  type VendorSummary,
  UNFINISHED_TICKET_STATUSES,
} from '@ams/shared';
import { dayInDhaka, endOfDay, startOfDay, toDay } from '../../common/day.js';
import { currentValueOf } from '../../common/depreciation.js';
import { DOWNTIME_SELECT, downtimeMinutes, toHours } from '../../common/downtime.js';
import type { Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { assetScope, departmentIdsOf } from '../assets/asset-scope.js';
import { budgetUse, usedPercent } from '../budgets/budget-use.js';
import { placeText } from '../physical-audit/physical-audits.service.js';
import { lineTotal } from '../tickets/ticket-mapper.js';
import { ticketScope } from '../tickets/ticket-scope.js';
import { adviceFor, costByAsset, sumOf, ZERO } from './repair-costs.js';

const DAY = 86_400_000;
const TOP = 10;

export interface ReportContext {
  tx: Tx;
  user: SessionUser;
  companyId: string;
  filter: ReportFilter;
  settings: CompanySettings;
  /** What the user may see and chose. "from" and "to" are the purchase date. */
  assets: Prisma.AssetWhereInput;
  /** The same without the purchase date, for reports about something that happened later. */
  assetPlace: Prisma.AssetWhereInput;
  /** The same for tickets, without a date. The department is that of the day of the ticket. */
  tickets: Prisma.TicketWhereInput;
  /** "from" and "to" as the time of the work. */
  period: { gte?: Date; lte?: Date };
  vendors: (where: Prisma.VendorRepairWhereInput) => Promise<VendorSummary[]>;
  /** The Bangla name for a user who reads Bangla. */
  localName: (item: { name: string; nameBn: string | null }) => string;
}

export async function reportContext(
  tx: Tx,
  user: SessionUser,
  filter: ReportFilter,
  settings: CompanySettings,
  findVendors: (tx: Tx, where: Prisma.VendorRepairWhereInput) => Promise<VendorSummary[]>,
): Promise<ReportContext> {
  const { from, to } = filter;
  // Undefined is "no filter" for Prisma, null would look for an empty column.
  const departmentId = filter.departmentId ?? undefined;
  const place = {
    branchId: filter.branchId ?? undefined,
    categoryId: filter.categoryId ?? undefined,
  };
  const bought =
    from || to
      ? { gte: from ? new Date(from) : undefined, lte: to ? new Date(to) : undefined }
      : undefined;
  const scope = await assetScope(tx, user);
  return {
    tx,
    user,
    companyId: user.company.id,
    filter,
    settings,
    assets: { AND: [scope, { ...place, departmentId, purchaseDate: bought }] },
    assetPlace: { AND: [scope, { ...place, departmentId }] },
    tickets: { AND: [await ticketScope(tx, user), { departmentId, asset: place }] },
    period: { gte: from ? startOfDay(from) : undefined, lte: to ? endOfDay(to) : undefined },
    vendors: (where) => findVendors(tx, where),
    localName: ({ name, nameBn }) => (user.locale === 'bn' && nameBn) || name,
  };
}

const finishedReports = ({ tx, companyId, tickets, period }: ReportContext) =>
  tx.serviceReport.findMany({
    where: { companyId, finishedAt: { not: null, ...period }, ticket: tickets },
    include: {
      parts: { include: { part: { select: { name: true, nameBn: true, unit: true } } } },
      technician: { select: { name: true } },
      ticket: {
        include: {
          asset: { select: { id: true, assetCode: true, name: true, purchasePrice: true } },
          department: { select: { name: true } },
          problemType: { select: { name: true, nameBn: true, isService: true } },
        },
      },
    },
    orderBy: [{ finishedAt: 'desc' }, { id: 'desc' }],
  });
type FinishedReport = Awaited<ReturnType<typeof finishedReports>>[number];

const totalCost = ({ totalCost: cost }: FinishedReport) => cost;
const partsCost = ({ parts }: FinishedReport) =>
  sumOf(parts, ({ quantity, unitPrice }) => lineTotal(quantity, unitPrice));

const percent = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : null;

/** From the report of the problem to the end of the work, without waiting for parts or a vendor. */
const workHours = ({ finishedAt, ticket }: FinishedReport) =>
  Math.max(0, (+finishedAt! - +ticket.createdAt) / 3_600_000 - ticket.waitingMinutes / 60);

const byText = (a: string, b: string) => a.localeCompare(b);

const costColumns = (reports: FinishedReport[]) => ({
  partsCost: sumOf(reports, partsCost).toString(),
  labourCost: sumOf(reports, (row) => row.labourCost).toString(),
  vendorCost: sumOf(reports, (row) => row.vendorCost).toString(),
  otherCost: sumOf(reports, (row) => row.otherCost).toString(),
  repairCost: sumOf(reports, totalCost).toString(),
});

/** How long each asset was out of use in the period. Without a period: the last 12 months. */
async function stoppedTickets({ tx, tickets, period }: ReportContext) {
  const to = period.lte && period.lte < new Date() ? period.lte : new Date();
  const from = period.gte ?? new Date(+to - 365 * DAY);
  const rows = await tx.ticket.findMany({
    where: {
      AND: [
        tickets,
        { createdAt: { lte: to } },
        { OR: [{ closedAt: null }, { closedAt: { gte: from } }] },
      ],
    },
    select: {
      ...DOWNTIME_SELECT,
      departmentId: true,
      department: { select: { name: true } },
      asset: {
        select: {
          id: true,
          assetCode: true,
          name: true,
          category: { select: { name: true, nameBn: true } },
        },
      },
    },
  });
  // An asset that moved counts for each department for the time it was there.
  return [...Map.groupBy(rows, ({ asset, departmentId }) => `${asset.id} ${departmentId}`).values()]
    .map((list) => {
      const { asset, department, departmentId } = list[0]!;
      const stopped = list.filter((ticket) => downtimeMinutes([ticket], from, to) > 0);
      return {
        asset,
        departmentId,
        department: department.name,
        tickets: stopped.length,
        hours: toHours(downtimeMinutes(stopped, from, to)),
      };
    })
    .filter(({ tickets: count }) => count > 0);
}

type Builder = (context: ReportContext) => Promise<ReportRow[]>;

/** One function for each report. The columns are in REPORTS of @ams/shared. */
export const REPORT_BUILDERS: Record<ReportKey, Builder> = {
  /** RP-01 */
  'department-assets': async ({ tx, companyId, assets, localName }) => {
    const groups = await tx.asset.groupBy({
      by: ['departmentId', 'categoryId', 'status'],
      where: assets,
      _count: true,
      _sum: { purchasePrice: true },
    });
    const departments = await tx.department.findMany({ where: { companyId } });
    const categories = await tx.category.findMany({ where: { companyId } });
    return [...Map.groupBy(groups, (row) => `${row.departmentId} ${row.categoryId}`)]
      .map(([id, rows]) => {
        const { departmentId, categoryId } = rows[0]!;
        const count = (...statuses: AssetStatus[]) =>
          rows
            .filter(({ status }) => statuses.length === 0 || statuses.includes(status))
            .reduce((sum, { _count }) => sum + _count, 0);
        return {
          id,
          department: departments.find((row) => row.id === departmentId)!.name,
          category: localName(categories.find((row) => row.id === categoryId)!),
          total: count(),
          active: count('ACTIVE'),
          inStock: count('IN_STOCK'),
          underRepair: count('UNDER_REPAIR'),
          damagedOrLost: count('DAMAGED', 'LOST'),
          scrapped: count('SCRAPPED'),
          value: sumOf(rows, ({ _sum }) => _sum.purchasePrice).toString(),
        };
      })
      .sort((a, b) => byText(a.department, b.department) || byText(a.category, b.category));
  },

  /** RP-02 */
  'asset-value': async ({ tx, assets, localName }) => {
    const rows = await tx.asset.findMany({
      where: assets,
      select: {
        status: true,
        purchasePrice: true,
        purchaseDate: true,
        category: { select: { id: true, name: true, nameBn: true, depreciationRate: true } },
      },
    });
    const all = sumOf(rows, ({ purchasePrice }) => purchasePrice).toNumber();
    return [...Map.groupBy(rows, ({ category }) => category.id)]
      .map(([id, list]) => {
        const { category } = list[0]!;
        const value = sumOf(list, ({ purchasePrice }) => purchasePrice);
        const priced = list.filter(({ purchasePrice }) => purchasePrice !== null).length;
        // An asset without a rate or a purchase date keeps its price.
        const currentValue = list.reduce(
          (sum, asset) => sum + (currentValueOf(asset) ?? asset.purchasePrice?.toNumber() ?? 0),
          0,
        );
        return {
          id,
          category: localName(category),
          total: list.length,
          withoutPrice: list.length - priced,
          value: value.toString(),
          averagePrice: priced ? value.dividedBy(priced).toFixed(0) : null,
          share: percent(value.toNumber(), all),
          rate: category.depreciationRate?.toNumber() ?? null,
          currentValue: String(currentValue),
        };
      })
      .sort((a, b) => Number(b.value) - Number(a.value));
  },

  /** RP-03 */
  breakdowns: async (context) => {
    const { tx, companyId, settings } = context;
    const top = [
      ...Map.groupBy(
        (await finishedReports(context)).filter(({ ticket }) => !ticket.problemType.isService),
        ({ ticket }) => ticket.asset.id,
      ).values(),
    ]
      .map((reports) => ({ reports, cost: sumOf(reports, totalCost) }))
      .sort((a, b) => b.reports.length - a.reports.length || b.cost.comparedTo(a.cost))
      .slice(0, TOP);
    // The advice looks at the whole life of the asset, whatever period was chosen.
    const costs = await costByAsset(tx, companyId, {
      id: { in: top.map(({ reports }) => reports[0]!.ticket.asset.id) },
    });
    return top.map(({ reports, cost }) => {
      const { asset, department } = reports[0]!.ticket;
      const { costPercent, advice } = adviceFor(
        asset.purchasePrice,
        costs.get(asset.id)!,
        settings,
      );
      return {
        id: asset.id,
        asset: asset.name,
        code: asset.assetCode,
        department: department.name,
        repairs: reports.length,
        repairCost: cost.toString(),
        ofPrice: costPercent,
        advice,
      };
    });
  },

  /** RP-04 */
  problems: async ({ tx, tickets, period, localName }) => {
    const rows = await tx.ticket.findMany({
      where: { AND: [tickets, { createdAt: period }] },
      select: {
        assetId: true,
        problemType: {
          select: {
            id: true,
            name: true,
            nameBn: true,
            category: { select: { name: true, nameBn: true } },
          },
        },
        report: { select: { totalCost: true, finishedAt: true } },
      },
    });
    return [...Map.groupBy(rows, ({ problemType }) => problemType.id)]
      .map(([id, list]) => {
        const { problemType } = list[0]!;
        return {
          id,
          problem: localName(problemType),
          category: problemType.category && localName(problemType.category),
          tickets: list.length,
          assets: new Set(list.map(({ assetId }) => assetId)).size,
          share: percent(list.length, rows.length),
          repairCost: sumOf(list, ({ report }) =>
            report?.finishedAt ? report.totalCost : null,
          ).toString(),
        };
      })
      .sort((a, b) => b.tickets - a.tickets || byText(a.problem, b.problem));
  },

  /** RP-05 */
  parts: async (context) => {
    const { localName } = context;
    const lines = (await finishedReports(context)).flatMap(({ parts }) => parts);
    // A part that is not in the list is known only by what the technician wrote.
    const keyOf = ({ partId, description }: (typeof lines)[number]) =>
      partId ?? `text:${description?.trim().toLowerCase()}`;
    return [...Map.groupBy(lines, keyOf)]
      .map(([id, list]) => {
        const { part, description } = list[0]!;
        return {
          id,
          part: part ? localName(part) : description,
          quantity: sumOf(list, ({ quantity }) => quantity).toNumber(),
          unit: part?.unit ?? null,
          repairs: new Set(list.map(({ serviceReportId }) => serviceReportId)).size,
          cost: sumOf(list, ({ quantity, unitPrice }) => lineTotal(quantity, unitPrice)).toString(),
        };
      })
      .sort((a, b) => Number(b.cost) - Number(a.cost));
  },

  'department-costs': async (context) =>
    [...Map.groupBy(await finishedReports(context), ({ ticket }) => ticket.departmentId)]
      .map(([id, reports]) => ({
        id,
        department: reports[0]!.ticket.department.name,
        repairs: reports.length,
        ...costColumns(reports),
      }))
      .sort((a, b) => Number(b.repairCost) - Number(a.repairCost)),

  /** RP-06: what the assets cost to buy, and every repair since. */
  'total-cost': async ({ tx, companyId, assets, localName }) => {
    const rows = await tx.asset.findMany({
      where: assets,
      select: {
        id: true,
        brand: true,
        model: true,
        purchasePrice: true,
        category: { select: { id: true, name: true, nameBn: true } },
      },
    });
    const costs = await costByAsset(tx, companyId, assets);
    const keyOf = ({ category, brand, model }: (typeof rows)[number]) =>
      [category.id, brand, model].map((part) => part?.trim().toLowerCase() ?? '').join('|');
    return [...Map.groupBy(rows, keyOf)]
      .map(([id, list]) => {
        const { category, brand, model } = list[0]!;
        const value = sumOf(list, ({ purchasePrice }) => purchasePrice);
        const repairCost = sumOf(list, (asset) => costs.get(asset.id)?.cost ?? null);
        const total = value.plus(repairCost);
        return {
          id,
          category: localName(category),
          brand,
          model,
          total: list.length,
          value: value.toString(),
          repairs: list.reduce((sum, asset) => sum + (costs.get(asset.id)?.repairs ?? 0), 0),
          repairCost: repairCost.toString(),
          totalCost: total.toString(),
          costPerAsset: total.dividedBy(list.length).toFixed(0),
        };
      })
      .sort((a, b) => Number(b.totalCost) - Number(a.totalCost));
  },

  /** RP-07: how many were new and closed on each day, and how many were left in the evening. */
  'daily-tickets': async ({ tx, filter, tickets }) => {
    const today = dayInDhaka();
    const last = filter.to && filter.to < today ? filter.to : today;
    const daysBefore = (count: number) => toDay(new Date(Date.parse(last) - count * DAY));
    const longest = daysBefore(MAX_REPORT_DAYS - 1);
    const wanted = filter.from ?? daysBefore(29);
    const first = wanted < longest ? longest : wanted;
    const rows = await tx.ticket.findMany({
      where: {
        AND: [
          tickets,
          { createdAt: { lte: endOfDay(last) } },
          { OR: [{ closedAt: null }, { closedAt: { gte: startOfDay(first) } }] },
        ],
      },
      select: { createdAt: true, resolvedAt: true, closedAt: true, dueAt: true, pausedAt: true },
    });
    const count = Math.round((Date.parse(last) - Date.parse(first)) / DAY) + 1;
    return Array.from({ length: Math.max(0, count) }, (_, index) => {
      const day = daysBefore(index);
      const start = startOfDay(day);
      const end = day === today ? new Date() : endOfDay(day);
      const isOn = (time: Date | null) => time !== null && time >= start && time <= end;
      const pending = rows.filter(({ createdAt, resolvedAt, closedAt }) => {
        const done = resolvedAt ?? closedAt;
        return createdAt <= end && (!done || done > end);
      });
      return {
        id: day,
        day,
        opened: rows.filter(({ createdAt }) => isOn(createdAt)).length,
        closed: rows.filter(({ closedAt }) => isOn(closedAt)).length,
        pending: pending.length,
        overdue: pending.filter(
          ({ dueAt, pausedAt }) => dueAt < (pausedAt && pausedAt < end ? pausedAt : end),
        ).length,
      };
    });
  },

  /** RP-08 */
  vendors: async ({ vendors, tickets, period }) =>
    (await vendors({ ticket: tickets, gatePass: { outAt: period } })).map((vendor) => ({
      id: vendor.id,
      vendor: vendor.name,
      jobs: vendor.jobs,
      averageDays: vendor.averageDays,
      totalCost: vendor.totalCost,
      costPerJob: vendor.costPerJob,
      cameBack: vendor.cameBack,
      cameBackShare: percent(vendor.cameBack, vendor.returned),
    })),

  /** RP-09 */
  scraps: async ({ tx, companyId, assetPlace, period }) => {
    const rows = await tx.assetScrap.findMany({
      where: { companyId, status: 'APPROVED', decidedAt: period, asset: assetPlace },
      include: { asset: { include: { department: { select: { name: true } } } } },
      orderBy: [{ decidedAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(({ asset, ...scrap }) => ({
      id: scrap.id,
      scrapNo: scrap.scrapNo,
      day: scrap.decidedAt && dayInDhaka(scrap.decidedAt),
      code: asset.assetCode,
      asset: asset.name,
      department: asset.department.name,
      reason: scrap.reason,
      value: asset.purchasePrice?.toString() ?? null,
      salePrice: scrap.salePrice?.toString() ?? null,
      buyer: scrap.buyer,
    }));
  },

  /** RP-10 */
  downtime: async (context) =>
    (await stoppedTickets(context))
      .map(({ asset, departmentId, department, tickets, hours }) => ({
        id: `${asset.id} ${departmentId}`,
        code: asset.assetCode,
        asset: asset.name,
        department,
        category: context.localName(asset.category),
        tickets,
        hours,
      }))
      .sort((a, b) => b.hours - a.hours),

  'department-downtime': async (context) =>
    [...Map.groupBy(await stoppedTickets(context), ({ departmentId }) => departmentId)]
      .map(([id, rows]) => ({
        id,
        department: rows[0]!.department,
        assets: rows.length,
        tickets: rows.reduce((sum, { tickets }) => sum + tickets, 0),
        hours: Math.round(rows.reduce((sum, { hours }) => sum + hours, 0) * 10) / 10,
      }))
      .sort((a, b) => b.hours - a.hours),

  /** RP-11 */
  audits: async ({ tx, companyId, assetPlace, period }) => {
    const rows = await tx.physicalAudit.findMany({
      where: {
        companyId,
        status: 'CLOSED',
        closedAt: period,
        items: { some: { asset: assetPlace } },
      },
      include: {
        department: { select: { name: true } },
        items: {
          where: { asset: assetPlace, result: { not: null } },
          select: { result: true },
        },
      },
      orderBy: { closedAt: 'desc' },
    });
    return rows.map(({ items, ...audit }) => {
      const count = (result: string) => items.filter((item) => item.result === result).length;
      return {
        id: audit.id,
        auditNo: audit.auditNo,
        day: audit.closedAt && dayInDhaka(audit.closedAt),
        title: audit.title,
        department: audit.department?.name ?? null,
        total: items.length,
        found: count('FOUND'),
        wrongPlace: count('WRONG_PLACE'),
        missing: count('MISSING'),
        foundShare: percent(count('FOUND'), items.length),
      };
    });
  },

  'audit-items': async ({ tx, companyId, assetPlace, period }) => {
    const name = { select: { name: true } } as const;
    const rows = await tx.physicalAuditItem.findMany({
      where: {
        companyId,
        result: { in: ['MISSING', 'WRONG_PLACE'] },
        asset: assetPlace,
        audit: { status: 'CLOSED', closedAt: period },
      },
      include: {
        asset: { select: { assetCode: true, name: true } },
        audit: { select: { auditNo: true, closedAt: true } },
        department: name,
        location: name,
        foundDepartment: name,
        foundLocation: name,
      },
      orderBy: [{ audit: { closedAt: 'desc' } }, { result: 'desc' }],
    });
    return rows.map((item) => ({
      id: item.id,
      code: item.asset.assetCode,
      asset: item.asset.name,
      result: item.result,
      place: placeText(item.department, item.location),
      foundAt: placeText(item.foundDepartment, item.foundLocation) || null,
      gatePassNo: item.gatePassNo,
      auditNo: item.audit.auditNo,
      day: item.audit.closedAt && dayInDhaka(item.audit.closedAt),
    }));
  },

  /** RP-12. In time: solved before the limit, which moves while nobody can work. */
  technicians: async (context) => {
    const { tx, tickets } = context;
    const reports = await finishedReports(context);
    const pending = await tx.ticket.groupBy({
      by: ['assignedToId'],
      where: {
        AND: [
          tickets,
          { assignedToId: { not: null }, status: { in: [...UNFINISHED_TICKET_STATUSES] } },
        ],
      },
      _count: true,
    });
    const openedAgain = await tx.ticketLog.groupBy({
      by: ['ticketId'],
      where: {
        companyId: context.companyId,
        event: 'REOPENED',
        ticketId: { in: reports.map(({ ticketId }) => ticketId) },
      },
    });
    const again = new Set(openedAgain.map(({ ticketId }) => ticketId));
    const byTechnician = Map.groupBy(reports, ({ technicianId }) => technicianId);
    const ids = new Set([...byTechnician.keys(), ...pending.map((row) => row.assignedToId!)]);
    const names = await tx.user.findMany({
      where: { companyId: context.companyId, id: { in: [...ids] } },
      select: { id: true, name: true },
    });
    return names
      .map(({ id, name }) => {
        const jobs = byTechnician.get(id) ?? [];
        const inTime = jobs.filter(({ finishedAt, ticket }) => finishedAt! <= ticket.dueAt).length;
        const hours = jobs.reduce((sum, job) => sum + workHours(job), 0);
        return {
          id,
          technician: name,
          jobs: jobs.length,
          averageHours: jobs.length > 0 ? Math.round((hours / jobs.length) * 10) / 10 : null,
          inTime,
          inTimeShare: percent(inTime, jobs.length),
          openedAgain: jobs.filter(({ ticketId }) => again.has(ticketId)).length,
          pending: pending.find((row) => row.assignedToId === id)?._count ?? 0,
        };
      })
      .sort((a, b) => b.jobs - a.jobs || byText(a.technician, b.technician));
  },

  /** FR-40: the budget year of the last day, and what it cost until then. */
  budget: async ({ tx, user, companyId, filter, settings, tickets }) => {
    const departments: Prisma.DepartmentWhereInput = { id: filter.departmentId ?? undefined };
    if (user.role.dataScope !== 'ALL') {
      departments.AND = { id: { in: await departmentIdsOf(tx, user) } };
    }
    const period = { startMonth: settings.budgetStartMonth, day: filter.to ?? dayInDhaka() };
    return (await budgetUse(tx, companyId, period, tickets, departments))
      .map((row) => ({
        id: row.id,
        department: row.name,
        budget: row.budget?.toString() ?? null,
        repairCost: row.spent.toString(),
        left: row.budget?.minus(row.spent).toString() ?? null,
        usedShare: usedPercent(row),
      }))
      .sort((a, b) => (b.usedShare ?? -1) - (a.usedShare ?? -1));
  },

  'asset-list': async ({ tx, assets, localName }) => {
    const name = { select: { name: true } };
    const rows = await tx.asset.findMany({
      where: assets,
      include: {
        category: { select: { name: true, nameBn: true } },
        branch: name,
        department: name,
        location: name,
        employee: name,
        supplier: name,
      },
      orderBy: { assetCode: 'asc' },
    });
    return rows.map((asset) => ({
      id: asset.id,
      code: asset.assetCode,
      asset: asset.name,
      category: localName(asset.category),
      brand: asset.brand,
      model: asset.model,
      serialNo: asset.serialNo,
      branch: asset.branch.name,
      department: asset.department.name,
      location: asset.location?.name ?? null,
      usedBy: asset.employee?.name ?? null,
      supplier: asset.supplier?.name ?? null,
      purchaseDate: asset.purchaseDate && toDay(asset.purchaseDate),
      value: asset.purchasePrice?.toString() ?? null,
      warrantyEnd: asset.warrantyEnd && toDay(asset.warrantyEnd),
      status: asset.status,
    }));
  },

  'stock-list': async ({ tx, companyId, localName }) => {
    const parts = await tx.part.findMany({
      where: { companyId, OR: [{ isActive: true }, { stock: { quantity: { gt: 0 } } }] },
      include: { stock: { select: { quantity: true } } },
      orderBy: { name: 'asc' },
    });
    return parts.map((part) => {
      const quantity = part.stock?.quantity ?? ZERO;
      return {
        id: part.id,
        partNo: part.partNo,
        part: localName(part),
        unit: part.unit,
        inStore: quantity.toNumber(),
        minimum: part.minimumStock,
        lastPrice: part.lastPrice?.toString() ?? null,
        value: part.lastPrice && lineTotal(quantity, part.lastPrice).toString(),
      };
    });
  },

  'service-report-list': async (context) =>
    (await finishedReports(context)).map((report) => ({
      id: report.id,
      reportNo: report.reportNo,
      ticketNo: report.ticket.ticketNo,
      day: dayInDhaka(report.finishedAt!),
      code: report.ticket.asset.assetCode,
      asset: report.ticket.asset.name,
      department: report.ticket.department.name,
      problem: context.localName(report.ticket.problemType),
      technician: report.technician.name,
      workDone: report.workDone,
      ...costColumns([report]),
    })),
};
