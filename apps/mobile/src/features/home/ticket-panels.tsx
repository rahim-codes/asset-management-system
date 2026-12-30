import type { Dashboard, TicketRow } from '@ams/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Section } from '@/components/ui/section';
import { Stats } from '@/components/ui/stats';
import { Text } from '@/components/ui/text';
import { TicketCard } from '@/features/tickets/ticket-card';
import type { useBoard } from '@/features/tickets/ticket-api';

type Board = NonNullable<ReturnType<typeof useBoard>['data']>;

const VISIBLE = 5;

/** Tickets that wait for an answer of this user. Hidden when there are none. */
export function WaitingTickets({ title, tickets }: { title: string; tickets: TicketRow[] }) {
  if (tickets.length === 0) return null;
  return (
    <Section isImportant title={title}>
      {tickets.map((ticket) => (
        <TicketCard key={ticket.id} ticket={ticket} />
      ))}
    </Section>
  );
}

interface TicketNumbersProps {
  today: NonNullable<Dashboard['ticketsToday']>;
  board: Board;
  mayAssign: boolean;
}

export function TicketNumbers({ today, board, mayAssign }: TicketNumbersProps) {
  const t = useTranslations('dashboard');
  return (
    <Section title={t('ticketsToday')}>
      <Stats
        items={[
          { label: t('new'), value: String(today.opened) },
          { label: t('closed'), value: String(today.closed) },
          { label: t('pending'), value: String(board.unfinished) },
          { label: t('overdue'), value: String(board.overdue), isBad: board.overdue > 0 },
        ]}
      />
      {mayAssign && board.counts.open > 0 && (
        <Alert>{t('waitForTechnician', { count: board.counts.open })}</Alert>
      )}
    </Section>
  );
}

/** What ends first is on top, so a technician starts there. */
export function NextTickets({ tickets }: { tickets: TicketRow[] }) {
  const t = useTranslations('dashboard');
  return (
    <View style={styles.list}>
      {tickets.length === 0 && (
        <Card>
          <Text color="inkMuted">{t('noTickets')}</Text>
        </Card>
      )}
      {tickets.slice(0, VISIBLE).map((ticket) => (
        <TicketCard key={ticket.id} ticket={ticket} />
      ))}
      <Button variant="link" label={t('allTickets')} onPress={() => router.navigate('/tickets')} />
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: 12 } });
