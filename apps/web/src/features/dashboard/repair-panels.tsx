import type { Dashboard, ReplaceCandidate } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { ColumnChart } from '@/components/charts/column-chart';
import { Panel } from '@/components/ui/panel';
import { assetPage } from '@/features/assets/asset-api';
import { formatMoney, formatMonth, formatShortMonth } from '@/lib/format';

export function RepairCostChart({ months }: { months: NonNullable<Dashboard['repairCosts']> }) {
  const t = useTranslations('dashboard');
  return (
    <Panel title={t('repairCostByMonth')}>
      <ColumnChart
        bars={months.map(({ month, cost }) => ({
          id: month,
          label: formatShortMonth(`${month}-01`),
          value: Number(cost),
          text: formatMoney(Math.round(Number(cost))),
          detail: `${formatMonth(`${month}-01`)}: ৳${formatMoney(cost)}`,
        }))}
      />
    </Panel>
  );
}

/** FR-29. The limits are in Setup, Rules. */
export function ReplaceList({ assets }: { assets: ReplaceCandidate[] }) {
  const t = useTranslations('dashboard');
  return (
    <Panel title={t('repairOrReplace')}>
      {assets.length === 0 && <p className="text-[15px] text-ink-muted">{t('nothingToReplace')}</p>}
      <ul>
        {assets.map(({ assetCode, name, costPercent, repairs }) => (
          <li
            key={assetCode}
            className="flex justify-between gap-4 border-b border-line py-2.5 text-[15px] last:border-0"
          >
            <span className="min-w-0">
              <Link href={assetPage(assetCode)} className="font-semibold underline">
                {name}
              </Link>
              <span className="block text-sm text-ink-muted">{assetCode}</span>
            </span>
            <span className="text-right font-semibold text-danger-ink">
              {costPercent === null
                ? t('repairs', { count: repairs })
                : t('ofPrice', { percent: costPercent, count: repairs })}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
