import { TICKET_STATUS_TONES, type TicketPriority, type TicketStatus } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const t = useTranslations('tickets.status');
  return <Badge tone={TICKET_STATUS_TONES[status]}>{t(status)}</Badge>;
}

export function UrgentBadge({ priority }: { priority: TicketPriority }) {
  const t = useTranslations('tickets.priorities');
  return priority === 'URGENT' ? <Badge tone="warn">{t('URGENT')}</Badge> : null;
}
