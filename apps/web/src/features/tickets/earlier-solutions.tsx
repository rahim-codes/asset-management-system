import type { EarlierSolution, TicketDetail } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Panel } from '@/components/ui/panel';
import { useCan } from '@/features/auth/use-session';
import { useLocalName } from '@/features/setup/use-master';
import { api } from '@/lib/api-client';
import { formatDate } from '@/lib/format';
import { TICKETS_PATH } from './ticket-api';

const SHOWN = 3;

/** FR-41: how the same problem was solved before, for the person who repairs it now. */
export function EarlierSolutions({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations('tickets');
  const can = useCan();
  const isUseful = can('service_reports.edit') && !['RESOLVED', 'CLOSED'].includes(ticket.status);
  const { data = [] } = useQuery({
    queryKey: [TICKETS_PATH, ticket.ticketNo, 'solutions'],
    queryFn: () => api<EarlierSolution[]>(`${TICKETS_PATH}/${ticket.id}/solutions`),
    enabled: isUseful,
  });
  if (!isUseful || data.length === 0) return null;
  const rest = data.slice(SHOWN);
  return (
    <Panel title={t('earlierSolutions')}>
      <Solutions items={data.slice(0, SHOWN)} />
      {rest.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[15px] font-semibold text-brand-ink underline">
            {t('moreSolutions', { count: rest.length })}
          </summary>
          <Solutions items={rest} />
        </details>
      )}
    </Panel>
  );
}

function Solutions({ items }: { items: EarlierSolution[] }) {
  const t = useTranslations('tickets');
  const localName = useLocalName();
  return (
    <ul>
      {items.map((item) => (
        <li
          key={item.id}
          className="border-b border-line py-3 text-[15px] first:pt-0 last:border-0"
        >
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <b>{item.asset.name}</b>
            <span className="text-sm text-ink-muted">{item.asset.assetCode}</span>
            {item.isSameAsset && <Badge tone="good">{t('sameAsset')}</Badge>}
          </p>
          {item.diagnosis && (
            <p className="mt-1 break-words whitespace-pre-line text-ink-muted">{item.diagnosis}</p>
          )}
          {item.workDone && <p className="mt-1 break-words whitespace-pre-line">{item.workDone}</p>}
          {item.parts.length > 0 && (
            <p className="mt-1">
              {t('usedParts', { parts: item.parts.map((part) => localName(part)).join(', ') })}
            </p>
          )}
          <p className="mt-1 text-sm text-ink-muted">
            {[item.ticketNo, formatDate(item.finishedOn), item.technician].join(', ')}
          </p>
        </li>
      ))}
    </ul>
  );
}
