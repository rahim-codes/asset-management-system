import type { TicketRow } from '@ams/shared';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useLocalName } from '@/features/setup/use-master';
import { ticketPage } from './ticket-api';
import { TicketBadges } from './ticket-badges';
import { useTimeLeft } from './use-ticket-time';

/** One ticket in a list. Pressing it opens the ticket. */
export function TicketCard({ ticket }: { ticket: TicketRow }) {
  const t = useTranslations('tickets');
  const localName = useLocalName();
  const { text: time, isLate } = useTimeLeft()(ticket);
  const { asset, department, waitingNote, assignedTo, status } = ticket;
  const place = [department.name, asset.location ?? asset.employee].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(ticketPage(ticket.ticketNo))}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <View style={styles.line}>
          <Text size="sm" color="inkMuted">
            {ticket.ticketNo}
          </Text>
          <Text size="sm" weight="semibold" color={isLate ? 'dangerInk' : 'inkMuted'}>
            {time}
          </Text>
        </View>
        <Text weight="bold">
          {asset.name}, {localName(ticket.problem)}
        </Text>
        <Text size="sm" color="inkMuted">
          {status === 'RESOLVED' ? t('waitingForUser') : (waitingNote ?? place)}
        </Text>
        <TicketBadges ticket={ticket} />
        {assignedTo && (
          <Text size="sm" weight="semibold" color="brandInk">
            {assignedTo.name}
          </Text>
        )}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  pressed: { opacity: 0.7 },
});
