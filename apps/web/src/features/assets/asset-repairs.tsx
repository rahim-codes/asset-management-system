import type { AssetDetail, AssetRepairRow, AssetRepairs } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { DataTable, type Column } from '@/components/ui/data-table';
import { useCan } from '@/features/auth/use-session';
import { useLocalName } from '@/features/setup/use-master';
import { reportPage } from '@/features/tickets/ticket-api';
import { api } from '@/lib/api-client';
import { formatDate, formatMoney } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { ASSETS_PATH } from './asset-api';

export const useAssetRepairs = (assetId: string) =>
  useQuery({
    queryKey: [ASSETS_PATH, assetId, 'repairs'],
    queryFn: () => api<AssetRepairs>(`${ASSETS_PATH}/${assetId}/repairs`),
  });

/** SRS section 6: too expensive or too often broken. Shown only when one of them is true. */
export function ReplacementAdvice({ asset }: { asset: AssetDetail }) {
  const t = useTranslations('repairs');
  const { data } = useAssetRepairs(asset.id);
  if (!data || asset.status === 'SCRAPPED') return null;
  const { costPercent, costLimit, repairLimit, isCostHigh, isRepairedOften } = data.advice;
  if (!isCostHigh && !isRepairedOften) return null;

  // Room on the right of the limit, so its line is not at the edge.
  const scale = Math.max(100, costPercent ?? 0);
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-danger-soft p-6 text-danger-ink">
      <h2 className="text-lg font-bold">{t('thinkAboutReplacing')}</h2>
      {costPercent !== null && (
        <>
          <p className="text-[15px]">
            {t('costShare', {
              percent: costPercent,
              cost: formatMoney(data.repairCost),
              price: formatMoney(asset.purchasePrice ?? 0),
            })}
          </p>
          <div className="relative mb-6 h-3 rounded-full bg-surface" aria-hidden="true">
            <div
              className="h-full rounded-full bg-danger-ink"
              style={{ width: `${(costPercent / scale) * 100}%` }}
            />
            <span
              className="absolute -top-1 h-5 border-l-2 border-ink"
              style={{ left: `${(costLimit / scale) * 100}%` }}
            />
            <span
              className="absolute top-5 -translate-x-1/2 text-sm whitespace-nowrap"
              style={{ left: `${(costLimit / scale) * 100}%` }}
            >
              {t('limit', { percent: costLimit })}
            </span>
          </div>
        </>
      )}
      <p className="text-[15px]">
        {t('timesInYear', { count: data.repairsLastYear, limit: repairLimit })}
      </p>
    </section>
  );
}

export function RepairHistory({ assetId }: { assetId: string }) {
  const t = useTranslations();
  const can = useCan();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const { data, error } = useAssetRepairs(assetId);
  const columns: Column<AssetRepairRow>[] = [
    {
      key: 'date',
      header: t('repairs.date'),
      render: (row) => <span className="whitespace-nowrap">{formatDate(row.finishedAt)}</span>,
    },
    { key: 'problem', header: t('tickets.problem'), render: (row) => localName(row.problem) },
    { key: 'work', header: t('repairs.workDone'), render: (row) => row.workDone },
    { key: 'technician', header: t('repairs.doneBy'), render: (row) => row.technician },
    {
      key: 'report',
      header: t('serviceReports.report'),
      render: (row) =>
        can('service_reports.view') ? (
          <Link
            href={reportPage(row.reportNo)}
            className="whitespace-nowrap text-brand-ink underline"
          >
            {row.reportNo}
          </Link>
        ) : (
          row.reportNo
        ),
    },
    {
      key: 'cost',
      header: t('repairs.cost'),
      align: 'right',
      render: (row) => formatMoney(row.cost),
    },
  ];
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">{t('assets.repairHistory')}</h2>
        {data && data.repairs.length > 0 && (
          <p className="text-[15px]">
            {t('repairs.totalRepairs', { count: data.repairs.length })}{' '}
            <strong className="tabular-nums">৳{formatMoney(data.repairCost)}</strong>
          </p>
        )}
      </div>
      {error && <Alert>{errorMessage(error)}</Alert>}
      {data?.repairs.length === 0 ? (
        <p className="rounded-lg bg-surface p-5 text-[15px] text-ink-muted">
          {t('assets.noRepairs')}
        </p>
      ) : (
        !error && <DataTable columns={columns} rows={data?.repairs} />
      )}
    </section>
  );
}
