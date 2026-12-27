import type { GatePassList, StockList } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Panel } from '@/components/ui/panel';
import { useCan } from '@/features/auth/use-session';
import { GATE_PASS_PATH, gatePassPage, useBackTime } from '@/features/gate-pass/gate-pass-api';
import { RunningLow } from '@/features/parts-stock/running-low';
import { STOCK_PATH } from '@/features/parts-stock/stock-api';
import { MovesToday } from '@/features/parts-stock/stock-moves';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';

/** For the people of the store: what to buy, what moved today, and what must come back. */
export function StorePanels() {
  const can = useCan();
  const { data: stock } = useQuery({
    queryKey: [STOCK_PATH, 'dashboard'],
    queryFn: () => api<StockList>(`${STOCK_PATH}?pageSize=1`),
  });
  return (
    <div>
      {stock && <RunningLow parts={stock.runningLow} />}
      <div className="grid items-start gap-5 md:grid-cols-2">
        <MovesToday />
        {can('gate_pass.view') && <OutsidePanel />}
      </div>
    </div>
  );
}

function OutsidePanel() {
  const t = useTranslations();
  const backTime = useBackTime();
  const { data } = useQuery({
    queryKey: [GATE_PASS_PATH, 'dashboard'],
    queryFn: () => api<GatePassList>(`${GATE_PASS_PATH}?status=OUTSIDE&pageSize=100`),
  });
  const passes = data?.items.toSorted((a, b) => a.returnBy.localeCompare(b.returnBy)) ?? [];
  return (
    <Panel title={t('dashboard.mustComeBack')}>
      {passes.length === 0 && (
        <p className="text-[15px] text-ink-muted">
          {t(data ? 'dashboard.allBack' : 'common.loading')}
        </p>
      )}
      <ul>
        {passes.map((pass) => {
          const { text, isLate } = backTime(pass);
          return (
            <li
              key={pass.id}
              className="flex justify-between gap-4 border-b border-line py-2.5 text-[15px] last:border-0"
            >
              <span className="min-w-0">
                <Link href={gatePassPage(pass.gatePassNo)} className="font-semibold underline">
                  {pass.asset.name}
                </Link>
                <span className="block text-sm text-ink-muted">
                  {t('gatePass.to', { number: pass.gatePassNo, supplier: pass.supplier })}
                </span>
              </span>
              <span className={cn('font-semibold whitespace-nowrap', isLate && 'text-danger-ink')}>
                {text}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
