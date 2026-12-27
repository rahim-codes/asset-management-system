import type { Dashboard, DashboardDepartment } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Stat } from '@/components/ui/stat';
import { formatMoney } from '@/lib/format';
import { useShortMoney } from '@/lib/use-short-money';

type Assets = NonNullable<Dashboard['assets']>;

interface AssetNumbersProps {
  assets: Assets;
  repairCosts: Dashboard['repairCosts'];
}

export function AssetNumbers({ assets, repairCosts }: AssetNumbersProps) {
  const t = useTranslations();
  const shortMoney = useShortMoney();
  const { statusCounts } = assets;
  const thisMonth = repairCosts?.at(-1);
  const states = [
    [t('assetStatus.ACTIVE'), statusCounts.ACTIVE],
    [t('assetStatus.IN_STOCK'), statusCounts.IN_STOCK],
    [t('assetStatus.UNDER_REPAIR'), statusCounts.UNDER_REPAIR],
    [t('assets.damagedOrLost'), statusCounts.DAMAGED + statusCounts.LOST],
    [t('assetStatus.SCRAPPED'), statusCounts.SCRAPPED],
  ] as const;
  return (
    <section className="rounded-lg bg-surface p-6">
      <dl className="grid gap-5 border-b border-line pb-5 sm:grid-cols-3">
        <Stat isLarge label={t('dashboard.assetsInTotal')} value={formatMoney(assets.total)} />
        <Stat isLarge label={t('dashboard.purchaseValue')} value={shortMoney(assets.value)} />
        {thisMonth && (
          <Stat
            isLarge
            label={t('dashboard.repairCostThisMonth')}
            value={`৳${formatMoney(thisMonth.cost)}`}
          />
        )}
      </dl>
      <dl className="grid grid-cols-2 gap-5 pt-5 sm:grid-cols-5">
        {states.map(([label, count]) => (
          <Stat key={label} label={label} value={formatMoney(count)} />
        ))}
      </dl>
    </section>
  );
}

export function DepartmentTable({ departments }: { departments: DashboardDepartment[] }) {
  const t = useTranslations();
  const number = (key: 'total' | 'active' | 'underRepair' | 'scrapped', header: string) => ({
    key,
    header,
    align: 'right' as const,
    render: (row: DashboardDepartment) => formatMoney(row[key]),
  });
  const columns: Column<DashboardDepartment>[] = [
    { key: 'name', header: t('common.department'), render: ({ name }) => <b>{name}</b> },
    number('total', t('dashboard.total')),
    number('active', t('assetStatus.ACTIVE')),
    number('underRepair', t('dashboard.repair')),
    number('scrapped', t('dashboard.scrap')),
    {
      key: 'value',
      header: t('dashboard.value'),
      align: 'right',
      render: ({ value }) => formatMoney(Math.round(Number(value))),
    },
  ];
  const sum = (pick: (row: DashboardDepartment) => number) =>
    formatMoney(Math.round(departments.reduce((total, row) => total + pick(row), 0)));
  return (
    <section className="min-w-0">
      <h2 className="mb-3 text-lg font-bold">{t('dashboard.byDepartment')}</h2>
      <DataTable
        columns={columns}
        rows={departments}
        footer={
          departments.length > 1
            ? [
                t('dashboard.total'),
                sum(({ total }) => total),
                sum(({ active }) => active),
                sum(({ underRepair }) => underRepair),
                sum(({ scrapped }) => scrapped),
                sum(({ value }) => Number(value)),
              ]
            : undefined
        }
      />
    </section>
  );
}
