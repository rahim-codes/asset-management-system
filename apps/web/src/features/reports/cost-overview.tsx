import type { ReportColumn, ReportKey, ReportRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { BarList } from '@/components/charts/bar-list';
import { Alert } from '@/components/ui/alert';
import { Panel } from '@/components/ui/panel';
import { formatMoney } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useReport, type FilterValues } from './report-api';
import { ReportTable, useReportLabels } from './report-table';

const TOP = 7;

/** What the overview is made of. The Excel file gets a sheet for each. */
export const OVERVIEW_REPORTS: ReportKey[] = [
  'breakdowns',
  'problems',
  'parts',
  'department-costs',
];

/** The page a manager opens first: what breaks, why, and what it costs. */
export function CostOverview({ filter }: { filter: FilterValues }) {
  const t = useTranslations('reports');
  const labels = useReportLabels();
  return (
    <div className="flex flex-col gap-5">
      <section>
        <h2 className="mb-3 text-lg font-bold">{labels.reports.breakdowns}</h2>
        <ReportTable report="breakdowns" filter={filter} />
        <p className="mt-2 text-sm text-ink-muted">{t('ofPriceHint')}</p>
      </section>
      <div className="grid items-start gap-5 md:grid-cols-2 print:grid-cols-2">
        <ReportBars
          title={t('commonProblems')}
          report="problems"
          filter={filter}
          name="problem"
          value="tickets"
          format={(value) => formatMoney(value)}
        />
        <ReportBars
          title={t('expensiveParts')}
          report="parts"
          filter={filter}
          name="part"
          value="cost"
          format={(value) => `৳${formatMoney(value)}`}
        />
      </div>
      <ReportBars
        title={labels.reports['department-costs']}
        report="department-costs"
        filter={filter}
        name="department"
        value="repairCost"
        format={(value) => `৳${formatMoney(value)}`}
        showSum
      />
    </div>
  );
}

interface ReportBarsProps {
  title: string;
  report: ReportKey;
  filter: FilterValues;
  name: ReportColumn;
  value: ReportColumn;
  format: (value: number) => string;
  showSum?: boolean;
}

function ReportBars({ title, report, filter, name, value, format, showSum }: ReportBarsProps) {
  const t = useTranslations('common');
  const errorMessage = useErrorMessage();
  const { data, error } = useReport(report, filter);
  const amount = (row: ReportRow) => Number(row[value] ?? 0);
  return (
    <Panel
      title={title}
      aside={showSum && data && <b className="text-lg">{format(Number(data.sums[value] ?? 0))}</b>}
    >
      {error && <Alert>{errorMessage(error)}</Alert>}
      {!data && !error && <p role="status">{t('loading')}</p>}
      {data?.rows.length === 0 && <p className="text-ink-muted">{t('nothingFound')}</p>}
      {data && (
        <BarList
          bars={data.rows.slice(0, TOP).map((row) => ({
            id: row.id,
            label: String(row[name] ?? ''),
            value: amount(row),
            text: format(amount(row)),
          }))}
        />
      )}
    </Panel>
  );
}
