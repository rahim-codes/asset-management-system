import type { StockRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useLocalName } from '@/features/setup/use-master';

const VISIBLE = 6;

/** FR-20: what the store must buy, the emptiest first. */
export function RunningLow({ parts }: { parts: StockRow[] }) {
  const t = useTranslations('stock');
  const localName = useLocalName();
  if (parts.length === 0) return null;
  return (
    <section className="mb-5 rounded-lg bg-danger-soft p-6 text-danger-ink">
      <h2 className="text-lg font-bold">{t('runningLow')}</h2>
      <p className="text-[15px]">{t('belowMinimum', { count: parts.length })}</p>
      <ul className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
        {parts.slice(0, VISIBLE).map((part) => (
          <li key={part.id} className="min-w-0 text-[15px]">
            <p className="flex justify-between gap-3">
              <span className="truncate font-semibold">{localName(part)}</span>
              <span className="whitespace-nowrap tabular-nums">
                {t('quantityOf', { quantity: part.quantity, minimum: part.minimumStock })}
              </span>
            </p>
            <div className="mt-1.5 h-2 rounded-full bg-surface" aria-hidden="true">
              <div
                className="h-full rounded-full bg-danger-ink"
                style={{ width: `${(Number(part.quantity) / part.minimumStock) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
      {parts.length > VISIBLE && (
        <p className="mt-4 text-[15px]">{t('moreLow', { count: parts.length - VISIBLE })}</p>
      )}
    </section>
  );
}
