import { formatDate, formatDateTime, formatMoney, type TicketLogRow } from '@ams/shared';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Section } from '@/components/ui/section';
import { Text } from '@/components/ui/text';
import { useColors } from '@/features/preferences/preferences-provider';
import { useDuration } from './use-ticket-time';

/** What happened, from the first line to the last. */
export function TicketTimeline({ logs }: { logs: TicketLogRow[] }) {
  const t = useTranslations('tickets');
  const colors = useColors();
  const duration = useDuration();

  const describe = ({ user, event, note, details }: TicketLogRow) => {
    const { technician, priority, hours, amount, limit, until, lateMinutes } = details;
    return [
      t('by', { name: user ?? t('system') }),
      technician && t('to', { name: technician }),
      priority &&
        hours !== undefined &&
        t('priorityLimit', { priority: t(`priorities.${priority}`), hours }),
      amount !== undefined &&
        (limit === undefined
          ? t('amount', { amount: formatMoney(amount) })
          : t('overLimit', { amount: formatMoney(amount), limit: formatMoney(limit) })),
      until && t('until', { date: formatDate(until) }),
      lateMinutes !== undefined && t('overTime', { time: duration(lateMinutes) }),
      event === 'AUTO_CLOSED' && t('noAnswer'),
      note,
    ].filter(Boolean);
  };

  return (
    <Section title={t('whatHappened')}>
      {logs.map((log) => (
        <View key={log.id} style={[styles.event, { borderLeftColor: colors.brand }]}>
          <Text size="sm" color="inkMuted">
            {formatDateTime(log.createdAt)}
          </Text>
          <Text weight="bold">{t(`events.${log.event}`)}</Text>
          <Text color="inkMuted">{describe(log).join('\n')}</Text>
        </View>
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({ event: { borderLeftWidth: 3, paddingLeft: 12 } });
