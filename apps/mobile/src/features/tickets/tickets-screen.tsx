import { onlyRaisesTickets, type TicketRow } from '@ams/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { PageTitle } from '@/components/ui/page-title';
import { QueryState } from '@/components/ui/query-state';
import { PullToRefresh } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useCan, useUser } from '@/features/auth/session';
import { OfflinePanel } from '@/features/offline/offline-panel';
import { newTicketPage, useBoard, useClosedTickets } from './ticket-api';
import { TicketCard } from './ticket-card';

/** MB-06. The API already leaves out what this user may not see. */
export function TicketsScreen() {
  const t = useTranslations('mobile');
  const tTickets = useTranslations('tickets');
  const can = useCan();
  const user = useUser();
  const insets = useSafeAreaInsets();
  // Who sees more than their own tickets can choose.
  const canChoose = user.role.dataScope !== 'OWN' && can('tickets.add');
  const [state, setState] = useState<'open' | 'closed'>('open');
  const [whose, setWhose] = useState<'mine' | 'everyone'>('mine');
  const isMine = canChoose && whose === 'mine';
  const board = useBoard({ isMine, enabled: state === 'open' });
  const closed = useClosedTickets({ isMine, enabled: state === 'closed' });
  const tickets = state === 'open' ? board : closed;
  // A finished repair waits for the user. For everybody else it is no work any more.
  const resolvedPlace = onlyRaisesTickets(user) || isMine ? -1 : 1;
  const place = ({ status }: TicketRow) => (status === 'RESOLVED' ? resolvedPlace : 0);
  const items = tickets.data?.items.toSorted((a, b) => place(a) - place(b));
  return (
    <FlatList
      data={items}
      keyExtractor={(ticket) => ticket.id}
      renderItem={({ item }) => <TicketCard ticket={item} />}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 24 }]}
      refreshControl={<PullToRefresh onRefresh={() => tickets.refetch()} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <PageTitle title={t('tickets')} />
          {can('tickets.add') && (
            <Button label={tTickets('new')} onPress={() => router.push(newTicketPage())} />
          )}
          <OfflinePanel />
          <Choice
            value={state}
            options={[
              { value: 'open', label: t('openTickets') },
              { value: 'closed', label: t('closedTickets') },
            ]}
            onChange={setState}
          />
          {canChoose && (
            <Choice
              value={whose}
              options={[
                { value: 'mine', label: t('mine') },
                { value: 'everyone', label: t('everyone') },
              ]}
              onChange={setWhose}
            />
          )}
        </View>
      }
      ListEmptyComponent={
        <View style={styles.header}>
          {items ? <Text color="inkMuted">{t('noTickets')}</Text> : <QueryState query={tickets} />}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 12,
  },
  header: { gap: 16, paddingBottom: 4 },
});
