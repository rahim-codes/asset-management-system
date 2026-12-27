import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Panel } from '@/components/ui/panel';
import { useAlerts } from '@/features/parts-stock/stock-api';
import { useWaitingTransfers } from './control-api';
import { TransferActions, usePlaceText } from './transfer-parts';

/** On the dashboard: handovers to confirm and requests to decide. Hidden when there are none. */
export function WaitingRequests() {
  const t = useTranslations('dashboard');
  const ts = useTranslations('scrap');
  const tn = useTranslations('nav');
  const placeText = usePlaceText();
  const { data: transfers = [] } = useWaitingTransfers();
  const {
    scraps = 0,
    expiring = 0,
    requisitions = 0,
    dueLoans = 0,
    licenses = 0,
  } = useAlerts().data ?? {};
  const links = [
    {
      href: '/requisition',
      count: requisitions,
      text: tn('requestsWaiting', { count: requisitions }),
    },
    { href: '/requisition/loans', count: dueLoans, text: tn('loansDue', { count: dueLoans }) },
    { href: '/maintenance/expiring', count: expiring, text: tn('expiring', { count: expiring }) },
    { href: '/licenses', count: licenses, text: tn('licensesEnding', { count: licenses }) },
    { href: '/scrap', count: scraps, text: ts('waiting', { count: scraps }) },
  ].filter(({ count }) => count > 0);
  if (transfers.length === 0 && links.length === 0) return null;
  return (
    <Panel title={t('waitingRequests')} className="border-2 border-brand">
      <ul>
        {transfers.map((transfer) => (
          <li
            key={transfer.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-2.5 text-[15px] last:border-0"
          >
            <span className="min-w-0">
              <b>{transfer.asset.name}</b>, {transfer.asset.assetCode}
              <span className="block text-sm text-ink-muted">
                {t('fromTo', { from: placeText(transfer.from), to: placeText(transfer.to) })}
              </span>
            </span>
            <TransferActions transfer={transfer} />
          </li>
        ))}
        {links.map(({ href, text }) => (
          <li key={href} className="border-b border-line py-2.5 text-[15px] last:border-0">
            <Link href={href} className="font-semibold underline">
              {text}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
