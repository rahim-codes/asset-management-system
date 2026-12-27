import {
  REPORT_LABELS,
  reportDefinition,
  wordFor,
  type PermissionKey,
  type ReportCell,
  type ReportColumn,
  type ReportColumnType,
  type ReportExport,
  type ReportFilter,
  type ReportKey,
  type ReportResult,
  type ReportRow,
  type SessionUser,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { writeTables, type ExcelType } from '../../common/excel.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { VendorRepairsService } from '../gate-pass/vendor-repairs.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { sumOf } from './repair-costs.js';
import { REPORT_BUILDERS, reportContext, type ReportContext } from './report-builders.js';

const TIMEOUT_MS = 60_000;

const EXCEL_TYPES: Record<ReportColumnType, ExcelType> = {
  text: 'text',
  count: 'integer',
  number: 'number',
  money: 'number',
  percent: 'percent',
  date: 'date',
  assetStatus: 'text',
  advice: 'text',
  scrapReason: 'text',
  auditResult: 'text',
};

export function assertMay(
  user: SessionUser,
  key: ReportKey,
  action: 'view' | 'export' | 'print',
): void {
  const { module, showsRepairCost } = reportDefinition(key);
  const needed: PermissionKey[] = [`${module}.${action}`];
  if (showsRepairCost) needed.push('service_reports.view');
  if (!needed.every((permission) => user.permissions.includes(permission))) {
    throw new AppException('FORBIDDEN');
  }
}

/** Section 7 of the SRS. The numbers are always counted now, from the tickets and assets. */
@Injectable()
export class ReportsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly settings: SettingsService,
    private readonly vendorRepairs: VendorRepairsService,
  ) {}

  run(user: SessionUser, key: ReportKey, filter: ReportFilter): Promise<ReportResult> {
    assertMay(user, key, 'view');
    return this.db.forCompany(
      user.company.id,
      async (tx) => this.build(await this.context(tx, user, filter), key),
      { timeoutMs: TIMEOUT_MS },
    );
  }

  /** An Excel file with one sheet for each report, in the language of the user. */
  async export(user: SessionUser, { reports, ...filter }: ReportExport): Promise<Buffer> {
    for (const key of reports) assertMay(user, key, 'export');
    const labels = REPORT_LABELS[user.locale];
    const results = await this.db.forCompany(
      user.company.id,
      (tx) => this.results(tx, user, reports, filter),
      { timeoutMs: TIMEOUT_MS },
    );
    return writeTables(
      results.map(({ key, result: { rows, sums } }) => {
        const definition = reportDefinition(key);
        const columns = Object.entries(definition.columns) as [ReportColumn, ReportColumnType][];
        const toText = (value: ReportCell | undefined, type: ReportColumnType): ReportCell => {
          if (value === null || value === undefined) return null;
          return wordFor(labels, type, value) ?? value;
        };
        return {
          name: labels.reports[key],
          columns: columns.map(([column, type]) => ({
            header: labels.columns[column],
            type: EXCEL_TYPES[type],
          })),
          rows: rows.map((row) => columns.map(([column, type]) => toText(row[column], type))),
          sums:
            rows.length > 0 && definition.sums.length > 0
              ? columns.map(([column], index) =>
                  index === 0 ? labels.sum : (sums[column] ?? null),
                )
              : undefined,
        };
      }),
    );
  }

  /** Several reports about the same period. The caller has checked the permission. */
  async results<K extends ReportKey>(tx: Tx, user: SessionUser, keys: K[], filter: ReportFilter) {
    const context = await this.context(tx, user, filter);
    const list: { key: K; result: ReportResult }[] = [];
    for (const key of keys) list.push({ key, result: await this.build(context, key) });
    return list;
  }

  private async context(tx: Tx, user: SessionUser, filter: ReportFilter): Promise<ReportContext> {
    const settings = await this.settings.getInTx(tx, user.company.id);
    return reportContext(tx, user, filter, settings, (inTx, where) =>
      this.vendorRepairs.compare(inTx, user, where),
    );
  }

  private async build(context: ReportContext, key: ReportKey): Promise<ReportResult> {
    const rows = await REPORT_BUILDERS[key](context);
    const { columns, sums } = reportDefinition(key);
    const total = (column: ReportColumn): ReportCell => {
      const sum = sumOf<ReportRow>(rows, (row) => new Prisma.Decimal(row[column] ?? 0));
      return columns[column] === 'money' ? sum.toString() : sum.toNumber();
    };
    return { rows, sums: Object.fromEntries(sums.map((column) => [column, total(column)])) };
  }
}
