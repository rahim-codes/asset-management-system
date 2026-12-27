import { z } from 'zod';
import type { PermissionModule } from '../constants/permissions.js';
import type { ReportColumn } from '../constants/report-labels.js';
import type { AssetStatus } from './assets.js';
import { optionalDate, optionalId } from './fields.js';
import type { ReplacementAdvice } from './tickets.js';

/** Decides how a value looks on the page and in Excel. Money is a text, as everywhere. */
export type ReportColumnType =
  | 'text'
  | 'count'
  | 'number'
  | 'money'
  | 'percent'
  | 'date'
  | 'assetStatus'
  | 'advice'
  | 'scrapReason'
  | 'auditResult';

export interface ReportDefinition {
  columns: Partial<Record<ReportColumn, ReportColumnType>>;
  /** Columns with a sum in the last line. */
  sums: ReportColumn[];
  /** What "from" and "to" mean: the day an asset was bought, or the day of the work. */
  dates: 'purchase' | 'work' | 'none';
  /** Whose view and export permission it needs. */
  module: PermissionModule;
  /** Repair costs are also behind service_reports.view. */
  showsRepairCost: boolean;
}

/** Section 7 of the SRS, and the lists that can be exported. A new one needs a builder in the API. */
export const REPORTS = {
  'department-assets': {
    columns: {
      department: 'text',
      category: 'text',
      total: 'count',
      active: 'count',
      inStock: 'count',
      underRepair: 'count',
      damagedOrLost: 'count',
      scrapped: 'count',
      value: 'money',
    },
    sums: ['total', 'active', 'inStock', 'underRepair', 'damagedOrLost', 'scrapped', 'value'],
    dates: 'purchase',
    module: 'reports',
    showsRepairCost: false,
  },
  'asset-value': {
    columns: {
      category: 'text',
      total: 'count',
      withoutPrice: 'count',
      value: 'money',
      averagePrice: 'money',
      share: 'percent',
      rate: 'percent',
      currentValue: 'money',
    },
    sums: ['total', 'withoutPrice', 'value', 'currentValue'],
    dates: 'purchase',
    module: 'reports',
    showsRepairCost: false,
  },
  breakdowns: {
    columns: {
      asset: 'text',
      code: 'text',
      department: 'text',
      repairs: 'count',
      repairCost: 'money',
      ofPrice: 'percent',
      advice: 'advice',
    },
    sums: [],
    dates: 'work',
    module: 'reports',
    showsRepairCost: true,
  },
  problems: {
    columns: {
      problem: 'text',
      category: 'text',
      tickets: 'count',
      assets: 'count',
      share: 'percent',
      repairCost: 'money',
    },
    sums: ['tickets', 'repairCost'],
    dates: 'work',
    module: 'reports',
    showsRepairCost: true,
  },
  parts: {
    columns: { part: 'text', quantity: 'number', unit: 'text', repairs: 'count', cost: 'money' },
    sums: ['cost'],
    dates: 'work',
    module: 'reports',
    showsRepairCost: true,
  },
  'department-costs': {
    columns: {
      department: 'text',
      repairs: 'count',
      partsCost: 'money',
      labourCost: 'money',
      vendorCost: 'money',
      otherCost: 'money',
      repairCost: 'money',
    },
    sums: ['repairs', 'partsCost', 'labourCost', 'vendorCost', 'otherCost', 'repairCost'],
    dates: 'work',
    module: 'reports',
    showsRepairCost: true,
  },
  'total-cost': {
    columns: {
      category: 'text',
      brand: 'text',
      model: 'text',
      total: 'count',
      value: 'money',
      repairs: 'count',
      repairCost: 'money',
      totalCost: 'money',
      costPerAsset: 'money',
    },
    sums: ['total', 'value', 'repairs', 'repairCost', 'totalCost'],
    dates: 'purchase',
    module: 'reports',
    showsRepairCost: true,
  },
  'daily-tickets': {
    columns: { day: 'date', opened: 'count', closed: 'count', pending: 'count', overdue: 'count' },
    sums: ['opened', 'closed'],
    dates: 'work',
    module: 'reports',
    showsRepairCost: false,
  },
  vendors: {
    columns: {
      vendor: 'text',
      jobs: 'count',
      averageDays: 'count',
      totalCost: 'money',
      costPerJob: 'money',
      cameBack: 'count',
      cameBackShare: 'percent',
    },
    sums: ['jobs', 'totalCost', 'cameBack'],
    dates: 'work',
    module: 'reports',
    showsRepairCost: true,
  },
  scraps: {
    columns: {
      scrapNo: 'text',
      day: 'date',
      code: 'text',
      asset: 'text',
      department: 'text',
      reason: 'scrapReason',
      value: 'money',
      salePrice: 'money',
      buyer: 'text',
    },
    sums: ['value', 'salePrice'],
    dates: 'work',
    module: 'reports',
    showsRepairCost: false,
  },
  downtime: {
    columns: {
      code: 'text',
      asset: 'text',
      department: 'text',
      category: 'text',
      tickets: 'count',
      hours: 'number',
    },
    sums: ['tickets', 'hours'],
    dates: 'work',
    module: 'reports',
    showsRepairCost: false,
  },
  'department-downtime': {
    columns: { department: 'text', assets: 'count', tickets: 'count', hours: 'number' },
    sums: ['assets', 'tickets', 'hours'],
    dates: 'work',
    module: 'reports',
    showsRepairCost: false,
  },
  audits: {
    columns: {
      auditNo: 'text',
      day: 'date',
      title: 'text',
      department: 'text',
      total: 'count',
      found: 'count',
      wrongPlace: 'count',
      missing: 'count',
      foundShare: 'percent',
    },
    sums: [],
    dates: 'work',
    module: 'reports',
    showsRepairCost: false,
  },
  'audit-items': {
    columns: {
      code: 'text',
      asset: 'text',
      result: 'auditResult',
      place: 'text',
      foundAt: 'text',
      gatePassNo: 'text',
      auditNo: 'text',
      day: 'date',
    },
    sums: [],
    dates: 'work',
    module: 'reports',
    showsRepairCost: false,
  },
  technicians: {
    columns: {
      technician: 'text',
      jobs: 'count',
      averageHours: 'number',
      inTime: 'count',
      inTimeShare: 'percent',
      openedAgain: 'count',
      pending: 'count',
    },
    sums: ['jobs', 'inTime', 'openedAgain', 'pending'],
    dates: 'work',
    module: 'reports',
    showsRepairCost: false,
  },
  budget: {
    columns: {
      department: 'text',
      budget: 'money',
      repairCost: 'money',
      left: 'money',
      usedShare: 'percent',
    },
    sums: ['budget', 'repairCost', 'left'],
    dates: 'work',
    module: 'reports',
    showsRepairCost: true,
  },
  'asset-list': {
    columns: {
      code: 'text',
      asset: 'text',
      category: 'text',
      brand: 'text',
      model: 'text',
      serialNo: 'text',
      branch: 'text',
      department: 'text',
      location: 'text',
      usedBy: 'text',
      supplier: 'text',
      purchaseDate: 'date',
      value: 'money',
      warrantyEnd: 'date',
      status: 'assetStatus',
    },
    sums: ['value'],
    dates: 'purchase',
    module: 'assets',
    showsRepairCost: false,
  },
  'stock-list': {
    columns: {
      partNo: 'text',
      part: 'text',
      unit: 'text',
      inStore: 'number',
      minimum: 'count',
      lastPrice: 'money',
      value: 'money',
    },
    sums: ['value'],
    dates: 'none',
    module: 'parts_stock',
    showsRepairCost: false,
  },
  'service-report-list': {
    columns: {
      reportNo: 'text',
      ticketNo: 'text',
      day: 'date',
      code: 'text',
      asset: 'text',
      department: 'text',
      problem: 'text',
      technician: 'text',
      workDone: 'text',
      partsCost: 'money',
      labourCost: 'money',
      vendorCost: 'money',
      otherCost: 'money',
      repairCost: 'money',
    },
    sums: ['partsCost', 'labourCost', 'vendorCost', 'otherCost', 'repairCost'],
    dates: 'work',
    module: 'service_reports',
    showsRepairCost: true,
  },
} as const satisfies Record<string, ReportDefinition>;

export type ReportKey = keyof typeof REPORTS;
export const REPORT_KEYS = Object.keys(REPORTS) as ReportKey[];
export const reportDefinition = (key: ReportKey): ReportDefinition => REPORTS[key];

export const reportFilterSchema = z.object({
  from: optionalDate,
  to: optionalDate,
  branchId: optionalId,
  departmentId: optionalId,
  categoryId: optionalId,
});
export type ReportFilter = z.infer<typeof reportFilterSchema>;

export const reportKeySchema = z.enum(REPORT_KEYS as [ReportKey, ...ReportKey[]]);

/** Several reports become the sheets of one Excel file: ?reports=problems,parts */
export const reportExportSchema = reportFilterSchema.extend({
  reports: z
    .string()
    .transform((value) => [...new Set(value.split(','))])
    .pipe(z.array(reportKeySchema).min(1)),
});
export type ReportExport = z.infer<typeof reportExportSchema>;

export type ReportCell = string | number | null;
export type ReportRow = { id: string } & Partial<Record<ReportColumn, ReportCell>>;

export interface ReportResult {
  rows: ReportRow[];
  sums: Partial<Record<ReportColumn, ReportCell>>;
}

/** FR-39: the summary of one month, such as 2026-11, as a PDF. */
export const summaryQuerySchema = z.object({
  month: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/),
});
export type SummaryQuery = z.infer<typeof summaryQuerySchema>;

/** Only this many days fit in the daily ticket report. */
export const MAX_REPORT_DAYS = 366;

export type Advice = 'REPAIR' | 'WATCH' | 'REPLACE';

/** WATCH: more than four fifths of the way to one of the limits. */
export const adviceOf = (advice: ReplacementAdvice, repairsLastYear: number): Advice => {
  if (advice.isCostHigh || advice.isRepairedOften) return 'REPLACE';
  const isNear =
    (advice.costPercent ?? 0) >= advice.costLimit * 0.8 || repairsLastYear >= advice.repairLimit;
  return isNear ? 'WATCH' : 'REPAIR';
};

// ---------------------------------------------------------------- Dashboard

export interface DashboardDepartment {
  id: string;
  name: string;
  total: number;
  active: number;
  underRepair: number;
  scrapped: number;
  value: string;
}

export interface ReplaceCandidate {
  assetCode: string;
  name: string;
  costPercent: number | null;
  repairs: number;
}

export interface BudgetUse {
  id: string;
  department: string;
  budget: string;
  spent: string;
  percent: number | null;
}

export interface TechnicianScore {
  id: string;
  name: string;
  jobs: number;
  inTimeShare: number | null;
  averageHours: number | null;
}

/** A part is null when the user may not see it. */
export interface Dashboard {
  assets: {
    total: number;
    value: string;
    statusCounts: Record<AssetStatus, number>;
    departments: DashboardDepartment[];
  } | null;
  /** Finished repairs of the last six months, this month last. */
  repairCosts: { month: string; cost: string }[] | null;
  replace: ReplaceCandidate[] | null;
  /** Of this budget year. The one that used most comes first. */
  budgets: BudgetUse[] | null;
  /** Work finished this month. */
  technicians: TechnicianScore[] | null;
  ticketsToday: { opened: number; closed: number } | null;
}
