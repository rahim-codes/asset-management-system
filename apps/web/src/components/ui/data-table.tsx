import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface Column<Row> {
  key: string;
  header: string;
  /** Numbers go to the right. */
  align?: 'right';
  render: (row: Row) => ReactNode;
}

interface DataTableProps<Row> {
  columns: Column<Row>[];
  /** Undefined while loading. */
  rows: Row[] | undefined;
  /** A last line with sums: one value for each column. */
  footer?: ReactNode[];
}

export function DataTable<Row extends { id: string }>({
  columns,
  rows,
  footer,
}: DataTableProps<Row>) {
  const t = useTranslations('common');
  return (
    <div className="relative overflow-x-auto rounded-lg bg-surface print:overflow-visible">
      <table className="w-full text-[15px] print:text-xs">
        <thead>
          <tr className="border-b border-line-strong text-left text-sm text-ink-muted">
            {columns.map(({ key, header, align }) => (
              <th
                key={key}
                scope="col"
                className={cn(
                  'px-4 py-3 font-semibold print:px-2 print:py-1.5',
                  align === 'right' && 'text-right',
                )}
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows?.map((row) => (
            <tr key={row.id} className="break-inside-avoid border-b border-line last:border-0">
              {columns.map(({ key, align, render }) => (
                <td
                  key={key}
                  className={cn(
                    'px-4 py-3 print:px-2 print:py-1.5',
                    align === 'right' && 'text-right tabular-nums',
                  )}
                >
                  {render(row)}
                </td>
              ))}
            </tr>
          ))}
          {!rows?.length && (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-ink-muted">
                {rows ? t('nothingFound') : t('loading')}
              </td>
            </tr>
          )}
        </tbody>
        {/* Browsers repeat a tfoot on every printed page, where it would look like a sum of that page. */}
        {footer && (
          <tfoot className="print:table-row-group">
            <tr className="border-t border-line-strong font-bold">
              {columns.map(({ key, align }, index) => (
                <td
                  key={key}
                  className={cn(
                    'px-4 py-3 print:px-2 print:py-1.5',
                    align === 'right' && 'text-right tabular-nums',
                  )}
                >
                  {footer[index]}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
