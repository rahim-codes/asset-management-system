import {
  REPORT_LABELS,
  WORD_TYPES,
  reportDefinition,
  wordFor,
  type ReportCell,
  type ReportColumn,
  type ReportColumnType,
  type ReportKey,
  type ReportRow,
} from '@ams/shared';
import { useLocale } from 'next-intl';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { DataTable, type Column } from '@/components/ui/data-table';
import { assetPage } from '@/features/assets/asset-api';
import { useCan } from '@/features/auth/use-session';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useReport, type FilterValues } from './report-api';

const ADVICE_TONES = { REPAIR: 'good', WATCH: 'neutral', REPLACE: 'warn' } as const;
const TEXT_TYPES: readonly ReportColumnType[] = ['text', 'date', ...WORD_TYPES];

export const useReportLabels = () => REPORT_LABELS[useLocale()];

/** Draws any report from its definition in @ams/shared. */
export function ReportTable({ report, filter }: { report: ReportKey; filter: FilterValues }) {
  const labels = useReportLabels();
  const errorMessage = useErrorMessage();
  const can = useCan();
  const { data, error } = useReport(report, filter);
  const definition = reportDefinition(report);

  const show = (value: ReportCell | undefined, type: ReportColumnType): ReactNode => {
    if (value === null || value === undefined) return null;
    switch (type) {
      case 'count':
      case 'number':
        return formatNumber(value);
      case 'money':
        return formatMoney(value);
      case 'percent':
        return `${value}%`;
      case 'date':
        return <span className="whitespace-nowrap">{formatDate(String(value))}</span>;
      case 'advice': {
        const advice = value as keyof typeof ADVICE_TONES;
        return <Badge tone={ADVICE_TONES[advice]}>{labels.advice[advice]}</Badge>;
      }
      default:
        return wordFor(labels, type, value) ?? value;
    }
  };

  const entries = Object.entries(definition.columns) as [ReportColumn, ReportColumnType][];
  const columns: Column<ReportRow>[] = entries.map(([key, type]) => ({
    key,
    header: labels.columns[key],
    align: TEXT_TYPES.includes(type) ? undefined : 'right',
    render: (row) =>
      key === 'code' && row.code && can('assets.view') ? (
        <Link
          href={assetPage(String(row.code))}
          className="font-semibold whitespace-nowrap text-brand-ink underline"
        >
          {row.code}
        </Link>
      ) : (
        show(row[key], type)
      ),
  }));
  const footer =
    data && data.rows.length > 1 && definition.sums.length > 0
      ? entries.map(([key, type], index) => (index === 0 ? labels.sum : show(data.sums[key], type)))
      : undefined;

  if (error) return <Alert>{errorMessage(error)}</Alert>;
  return <DataTable columns={columns} rows={data?.rows} footer={footer} />;
}
