import type { BudgetUse, TechnicianScore } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { Panel } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { formatMoney, formatNumber } from '@/lib/format';

/** FR-40. The bar is the part of the budget that is gone, so a full one is the end of it. */
export function BudgetPanel({ budgets }: { budgets: BudgetUse[] }) {
  const t = useTranslations('dashboard');
  if (budgets.length === 0) return null;
  return (
    <Panel title={t('repairBudget')}>
      <ul className="flex flex-col gap-3.5">
        {budgets.map(({ id, department, budget, spent, percent }) => {
          const isOver = Number(spent) > Number(budget);
          return (
            <li key={id} className="text-[15px]">
              <p className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{department}</span>
                <span className={cn('font-semibold', isOver && 'text-danger-ink')}>
                  {isOver ? t('overBudget', { percent: percent ?? 0 }) : `${percent ?? 0}%`}
                </span>
              </p>
              <div
                className="mt-1 h-2.5 overflow-hidden rounded bg-surface-muted"
                aria-hidden="true"
              >
                <div
                  className={cn('h-full rounded-r', isOver ? 'bg-danger-ink' : 'bg-brand')}
                  style={{ width: `${Math.min(100, percent ?? 0)}%` }}
                />
              </div>
              <p className="mt-1 text-sm text-ink-muted">
                {t('spentOf', { spent: formatMoney(spent), budget: formatMoney(budget) })}
              </p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** RP-12 in short: the work that was finished this month. */
export function TechnicianPanel({ technicians }: { technicians: TechnicianScore[] }) {
  const t = useTranslations('dashboard');
  return (
    <Panel title={t('techniciansThisMonth')}>
      {technicians.length === 0 && (
        <p className="text-[15px] text-ink-muted">{t('noWorkThisMonth')}</p>
      )}
      <ul>
        {technicians.map(({ id, name, jobs, inTimeShare, averageHours }) => (
          <li
            key={id}
            className="flex justify-between gap-4 border-b border-line py-2.5 text-[15px] last:border-0"
          >
            <span className="min-w-0">
              <b>{name}</b>
              <span className="block text-sm text-ink-muted">
                {t('averageTime', { hours: formatNumber(averageHours ?? 0) })}
              </span>
            </span>
            <span className="text-right font-semibold">
              {t('jobs', { count: jobs })}
              <span className="block text-sm font-normal text-ink-muted">
                {t('inTime', { percent: inTimeShare ?? 0 })}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
