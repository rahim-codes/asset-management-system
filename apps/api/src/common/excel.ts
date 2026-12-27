import writeXlsxFile from 'write-excel-file/node';

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export type ExcelType = 'text' | 'integer' | 'number' | 'percent' | 'date';

export interface ExcelTable {
  name: string;
  columns: { header: string; type: ExcelType }[];
  /** A day is a text such as 2026-12-22. */
  rows: (string | number | null)[][];
  /** Printed bold below the rows. */
  sums?: (string | number | null)[];
}

const FORMATS = { integer: '#,##0', number: '#,##0.00', percent: '0%', date: 'dd mmm yyyy' };
const WIDTHS: Record<ExcelType, number> = {
  text: 28,
  integer: 14,
  number: 18,
  percent: 12,
  date: 14,
};

/** Excel allows 31 characters and none of these. */
const sheetName = (name: string) => name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);

function toCell(value: string | number | null | undefined, type: ExcelType) {
  if (value === null || value === undefined || value === '') return null;
  // A text cell is never a formula, also when it starts with "=".
  if (type === 'text') return { value: String(value), type: String };
  if (type === 'date') return { value: new Date(value), type: Date, format: FORMATS.date };
  const number = Number(value);
  return {
    value: type === 'percent' ? number / 100 : number,
    type: Number,
    format: FORMATS[type],
  };
}

/** One sheet for each table. */
export function writeTables(tables: ExcelTable[]): Promise<Buffer> {
  return writeXlsxFile(
    tables.map(({ name, columns, rows, sums }) => ({
      sheet: sheetName(name),
      data: [
        columns.map(({ header }) => ({
          value: header,
          fontWeight: 'bold' as const,
          backgroundColor: '#dceaea',
        })),
        ...rows.map((row) => columns.map(({ type }, index) => toCell(row[index], type))),
        ...(sums
          ? [
              columns.map(({ type }, index) => {
                // The word "Total" stands in a column of any type.
                const value = sums[index];
                const cell = toCell(
                  value,
                  typeof value === 'string' && index === 0 ? 'text' : type,
                );
                return cell && { ...cell, fontWeight: 'bold' as const };
              }),
            ]
          : []),
      ],
      columns: columns.map(({ type }) => ({ width: WIDTHS[type] })),
      stickyRowsCount: 1,
    })),
  ).toBuffer();
}
