import {
  IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  type AssetInput,
  type ImportColumn,
  type ImportResult,
  type ImportRowError,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { readSheet } from 'read-excel-file/node';
import writeXlsxFile from 'write-excel-file/node';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Asset } from '../../generated/prisma/client.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { nextCodes } from '../master/code-counter.js';
import {
  checkImportRow,
  loadLookups,
  normalize,
  REQUIRED_COLUMNS,
  STATUS_NAMES,
  toText,
  type ImportValues,
} from './asset-import.rules.js';
import { toColumns } from './assets.service.js';

const COLUMNS = Object.keys(IMPORT_COLUMNS) as ImportColumn[];
const IMPORT_TIMEOUT_MS = 60_000;

/** FR-11: many assets from one Excel file. Wrong rows are listed and never stop the good ones. */
@Injectable()
export class AssetImportService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  /** An empty file with the right columns, and a second sheet with the names that can be used. */
  async template(companyId: string): Promise<Buffer> {
    const lists = await this.db.forCompany(companyId, async (tx) => {
      const args = { where: { companyId, isActive: true }, orderBy: { name: 'asc' } } as const;
      return {
        category: (await tx.category.findMany(args)).map((row) => row.name),
        supplier: (await tx.supplier.findMany(args)).map((row) => row.name),
        branch: (await tx.branch.findMany(args)).map((row) => row.name),
        department: (await tx.department.findMany(args)).map((row) => row.name),
        location: (await tx.location.findMany(args)).map((row) => row.name),
        employeeNo: (await tx.employee.findMany(args)).map((row) => row.employeeNo),
        status: Object.values(STATUS_NAMES),
      };
    });
    const names = Object.entries(lists) as [ImportColumn, string[]][];
    const longest = Math.max(...names.map(([, values]) => values.length));
    const header = (column: ImportColumn) => ({
      value: IMPORT_COLUMNS[column],
      fontWeight: 'bold' as const,
      backgroundColor: REQUIRED_COLUMNS.includes(column) ? '#fddfd0' : '#dceaea',
    });
    return writeXlsxFile([
      {
        sheet: 'Assets',
        data: [COLUMNS.map(header)],
        columns: COLUMNS.map(() => ({ width: 20 })),
        stickyRowsCount: 1,
      },
      {
        sheet: 'Names to use',
        data: [
          names.map(([column]) => header(column)),
          ...Array.from({ length: longest }, (_, row) =>
            names.map(([, values]) => (values[row] === undefined ? null : { value: values[row] })),
          ),
        ],
        columns: names.map(() => ({ width: 24 })),
        stickyRowsCount: 1,
      },
    ]).toBuffer();
  }

  /** With isDryRun nothing is saved: the person sees the wrong rows first. */
  async run(actor: Actor, content: Buffer, isDryRun: boolean): Promise<ImportResult> {
    const rows = await this.read(content);
    return this.db.forCompany(
      actor.companyId,
      async (tx) => {
        const lookups = await loadLookups(tx, actor.user);
        const errors: ImportRowError[] = [];
        const good: AssetInput[] = [];
        for (const { row, values } of rows) {
          const input = checkImportRow(values, lookups, (column, problem) =>
            errors.push({ row, column, problem, value: toText(values[column]).slice(0, 100) }),
          );
          if (input) good.push(input);
        }
        return {
          goodRows: good.length,
          badRows: rows.length - good.length,
          errors,
          createdCodes: isDryRun ? [] : await this.save(tx, actor, good, lookups.prefixes),
        };
      },
      { timeoutMs: IMPORT_TIMEOUT_MS },
    );
  }

  private async read(content: Buffer): Promise<{ row: number; values: ImportValues }[]> {
    const sheet = await readSheet(content).catch(() => {
      throw new AppException('WRONG_EXCEL_FILE');
    });
    const header = (sheet[0] ?? []).map((cell) => normalize(toText(cell)));
    const positionOf = (column: ImportColumn) => header.indexOf(normalize(IMPORT_COLUMNS[column]));
    if (REQUIRED_COLUMNS.some((column) => positionOf(column) === -1)) {
      throw new AppException('WRONG_EXCEL_FILE');
    }
    const positions = COLUMNS.map((column) => [column, positionOf(column)] as const);
    const rows = sheet
      .slice(1)
      .map((cells, index) => ({
        row: index + 2,
        values: Object.fromEntries(
          positions.map(([column, position]) => [column, cells[position] ?? null]),
        ) as ImportValues,
      }))
      .filter(({ values }) => COLUMNS.some((column) => toText(values[column]) !== ''));
    if (rows.length === 0 || rows.length > MAX_IMPORT_ROWS) {
      throw new AppException('WRONG_EXCEL_FILE');
    }
    return rows;
  }

  private async save(
    tx: Tx,
    { companyId, user, ipAddress }: Actor,
    inputs: AssetInput[],
    prefixes: Map<string, string>,
  ): Promise<string[]> {
    const created: Asset[] = [];
    for (const [prefix, group] of Map.groupBy(inputs, ({ categoryId }) =>
      prefixes.get(categoryId)!,
    )) {
      const codes = await nextCodes(tx, companyId, prefix, group.length);
      const assets = await tx.asset.createManyAndReturn({
        data: group.map((input, i) => ({ ...toColumns(input), companyId, assetCode: codes[i]! })),
      });
      created.push(...assets);
    }
    await tx.assetAssignment.createMany({
      data: created.map(({ id, departmentId, locationId, employeeId }) => ({
        companyId,
        assetId: id,
        departmentId,
        locationId,
        employeeId,
        assignedById: user.id,
      })),
    });
    await this.audit.recordMany(
      tx,
      { companyId, userId: user.id, ipAddress, action: 'IMPORT', entity: 'asset' },
      created.map((asset) => ({ entityId: asset.id, after: asset })),
    );
    return created.map((asset) => asset.assetCode);
  }
}
