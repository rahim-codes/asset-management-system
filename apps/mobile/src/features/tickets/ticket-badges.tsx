import { TICKET_STATUS_TONES, type TicketRow } from '@ams/shared';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Badge } from '@/components/ui/badge';

export function TicketBadges({ ticket }: { ticket: Pick<TicketRow, 'status' | 'priority'> }) {
  const t = useTranslations('tickets');
  return (
    <View style={styles.row}>
      <Badge tone={TICKET_STATUS_TONES[ticket.status]}>{t(`status.${ticket.status}`)}</Badge>
      {ticket.priority === 'URGENT' && <Badge tone="warn">{t('priorities.URGENT')}</Badge>}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
