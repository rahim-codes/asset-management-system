'use client';

import { REPORT_KEYS, reportDefinition, type ReportKey } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { FilterTabs } from '@/components/ui/tabs';
import { useCan, useSession } from '@/features/auth/use-session';
import { useLocalName, useMasterOptions } from '@/features/setup/use-master';
import { cn } from '@/lib/cn';
import { dayBefore, formatDate, today } from '@/lib/format';
import { usePrintName } from '@/lib/use-print-name';
import { CostOverview, OVERVIEW_REPORTS } from './cost-overview';
import { ExportButton } from './export-button';
import { useMayReport, type FilterValues } from './report-api';
import { ReportFilters } from './report-filters';
import { ReportTable, useReportLabels } from './report-table';
import { SummaryButton } from './summary-button';

type Tab = 'overview' | ReportKey;
/** The two days mean different things in different reports, so each kind keeps its own. */
type DateKind = 'work' | 'purchase' | 'daily';

function dateKindOf(tab: Tab): DateKind {
  if (tab === 'daily-tickets') return 'daily';
  return tab !== 'overview' && reportDefinition(tab).dates === 'purchase' ? 'purchase' : 'work';
}

/** More columns than this do not fit on an upright page. */
const MAX_UPRIGHT_COLUMNS = 7;

/** Section 7 of the SRS. Printing saves the page as PDF too. */
export function ReportsScreen() {
  const t = useTranslations('reports');
  const labels = useReportLabels();
  const can = useCan();
  const mayReport = useMayReport();
  const { data: user } = useSession();
  const [chosen, setChosen] = useState<Tab | null>(null);
  const [place, setPlace] = useState<FilterValues>({});
  const [dates, setDates] = useState<Record<DateKind, FilterValues>>(() => ({
    work: { from: `${today().slice(0, 4)}-01-01`, to: today() },
    purchase: {},
    // One line for each day, so a year would be long.
    daily: { from: dayBefore(29), to: today() },
  }));

  const keys = REPORT_KEYS.filter(
    (key) => reportDefinition(key).module === 'reports' && mayReport(key, 'view'),
  );
  const tabs: Tab[] = OVERVIEW_REPORTS.every((key) => keys.includes(key))
    ? ['overview', ...keys]
    : keys;
  const tab = chosen ?? tabs[0]!;
  const kind = dateKindOf(tab);
  const filter = { ...dates[kind], ...place };
  const nameOf = (key: Tab) => (key === 'overview' ? t('overview') : labels.reports[key]);
  const isWide =
    tab !== 'overview' && Object.keys(reportDefinition(tab).columns).length > MAX_UPRIGHT_COLUMNS;
  usePrintName(nameOf(tab));

  return (
    <div className={cn(isWide ? '[page:report-wide]' : '[page:report-sheet]')}>
      <p className="hidden text-lg font-bold print:block">{user?.company.name}</p>
      <PageHeader
        title={nameOf(tab)}
        description={useFilterText(filter, kind)}
        actions={
          <>
            <SummaryButton />
            <ExportButton reports={tab === 'overview' ? OVERVIEW_REPORTS : [tab]} filter={filter} />
            {can('reports.print') && (
              <Button onClick={() => window.print()}>{t('saveAsPdf')}</Button>
            )}
          </>
        }
      />
      <div className="mb-5 print:hidden">
        <FilterTabs
          label={t('title')}
          value={tab}
          onChange={setChosen}
          options={tabs.map((value) => ({ value, label: nameOf(value) }))}
        />
      </div>
      <ReportFilters
        value={filter}
        dates={kind === 'purchase' ? 'purchase' : 'work'}
        onChange={({ from, to, ...rest }) => {
          setPlace((current) => ({ ...current, ...rest }));
          setDates((current) => ({
            ...current,
            [kind]: { from: from ?? current[kind].from, to: to ?? current[kind].to },
          }));
        }}
      />
      {tab === 'overview' ? (
        <CostOverview filter={filter} />
      ) : (
        // A new table for each report, or the rows of the last one would show in its columns.
        <ReportTable key={tab} report={tab} filter={filter} />
      )}
      {(tab === 'budget' || tab === 'technicians') && (
        <p className="mt-2 text-sm text-ink-muted">
          {t(tab === 'budget' ? 'budgetHint' : 'techniciansHint')}
        </p>
      )}
    </div>
  );
}

/** "1 Jan 2026 to 25 Dec 2026, Dyeing". On paper the filters are not there to read. */
function useFilterText(filter: FilterValues, kind: DateKind): string {
  const t = useTranslations('reports');
  const localName = useLocalName();
  const lists = [
    [filter.branchId, useMasterOptions('branches').data],
    [filter.departmentId, useMasterOptions('departments').data],
    [filter.categoryId, useMasterOptions('categories').data],
  ] as const;
  const { from, to } = filter;
  const period = () => {
    if (from && to) return t('period', { from: formatDate(from), to: formatDate(to) });
    if (from) return t('since', { from: formatDate(from) });
    if (to) return t('until', { to: formatDate(to) });
    return null;
  };
  const time = period();
  return (
    [
      time && kind === 'purchase' ? t('bought', { period: time }) : time,
      ...lists.map(([id, options]) => {
        const found = id && options?.find((row) => row.id === id);
        return found ? localName(found) : null;
      }),
    ]
      .filter(Boolean)
      .join(', ') || t('everything')
  );
}
