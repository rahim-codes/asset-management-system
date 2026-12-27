import type { TicketPriority, TicketStatus } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';

const TONES = {
  OPEN: 'warn',
  ASSIGNED: 'neutral',
  IN_PROGRESS: 'good',
  WAITING_APPROVAL: 'warn',
  WAITING_PARTS: 'neutral',
  AT_VENDOR: 'neutral',
  RESOLVED: 'good',
  CLOSED: 'neutral',
} as const satisfies Record<TicketStatus, string>;

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const t = useTranslations('tickets.status');
  return <Badge tone={TONES[status]}>{t(status)}</Badge>;
}

export function UrgentBadge({ priority }: { priority: TicketPriority }) {
  const t = useTranslations('tickets.priorities');
  return priority === 'URGENT' ? <Badge tone="warn">{t('URGENT')}</Badge> : null;
}
