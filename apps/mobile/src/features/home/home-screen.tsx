import {
  canManageTickets,
  formatLongDate,
  onlyRaisesTickets,
  type Dashboard,
  type TicketStatus,
} from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { PageTitle } from '@/components/ui/page-title';
import { QueryState } from '@/components/ui/query-state';
import { Screen } from '@/components/ui/screen';
import { AlertBell } from '@/features/alerts/alert-bell';
import { useCan, useUser } from '@/features/auth/session';
import { OfflinePanel } from '@/features/offline/offline-panel';
import { usePrepareOffline } from '@/features/offline/use-prepare-offline';
import { newTicketPage, useBoard } from '@/features/tickets/ticket-api';
import { WaitingTransfers } from '@/features/transfers/waiting-transfers';
import { api } from '@/lib/api-client';
import { DASHBOARD, EVERY_MINUTE } from '@/lib/query';
import { useRefresh } from '@/lib/use-step';
import { AssetNumbers, RunningLow } from './company-panels';
import { NextTickets, TicketNumbers, WaitingTickets } from './ticket-panels';

const useDashboard = () =>
  useQuery({
    queryKey: [DASHBOARD],
    queryFn: () => api<Dashboard>('/dashboard'),
    refetchInterval: EVERY_MINUTE,
  });

/**
 * MB-02: the work and the numbers of today. What it shows follows from the permissions, so a new
 * role needs no work here.
 */
export function HomeScreen() {
  const t = useTranslations();
  const can = useCan();
  const user = useUser();
  const dashboard = useDashboard();
  const refresh = useRefresh();
  const { data } = dashboard;
  const board = useBoard({ enabled: Boolean(data?.ticketsToday) });
  usePrepareOffline(board.data?.items);
  return (
    <Screen onRefresh={refresh}>
      <View style={styles.top}>
        <Logo />
        <AlertBell />
      </View>
      <PageTitle
        title={user.name}
        hint={`${formatLongDate(new Date())}, ${t(`dashboard.scope.${user.role.dataScope}`)}`}
      />
      <OfflinePanel />
      {can('assets.view', 'tickets.add') && (
        <Button label={t('mobile.scan')} onPress={() => router.navigate('/scan')} />
      )}
      {can('tickets.add') && (
        <Button
          variant="outline"
          label={t('tickets.new')}
          onPress={() => router.push(newTicketPage())}
        />
      )}
      {can('physical_audit.view', 'transfer.view') && (
        <View style={styles.row}>
          {can('physical_audit.view') && (
            <View style={styles.half}>
              <Button
                variant="outline"
                label={t('physicalAudit.title')}
                onPress={() => router.push('/audits')}
              />
            </View>
          )}
          {can('transfer.view') && (
            <View style={styles.half}>
              <Button
                variant="outline"
                label={t('transfer.title')}
                onPress={() => router.push('/transfers')}
              />
            </View>
          )}
        </View>
      )}
      <WaitingTransfers />
      {!data && <QueryState query={dashboard} />}
      {data?.ticketsToday && <TicketWork today={data.ticketsToday} />}
      {can('parts_stock.add') && <RunningLow />}
      {data?.assets && <AssetNumbers assets={data.assets} repairCosts={data.repairCosts} />}
    </Screen>
  );
}

function TicketWork({ today }: { today: NonNullable<Dashboard['ticketsToday']> }) {
  const t = useTranslations('dashboard');
  const can = useCan();
  const user = useUser();
  const board = useBoard();
  if (!board.data) return <QueryState query={board} />;

  const withStatus = (status: TicketStatus) =>
    board.data.items.filter((ticket) => ticket.status === status);
  const toApprove = can('service_reports.approve') ? withStatus('WAITING_APPROVAL') : [];
  const toCheck = onlyRaisesTickets(user) ? withStatus('RESOLVED') : [];
  const next = board.data.items.filter(
    (ticket) => ticket.status !== 'RESOLVED' && !toApprove.includes(ticket),
  );
  return (
    <>
      <WaitingTickets title={t('needApproval')} tickets={toApprove} />
      <WaitingTickets title={t('needCheck')} tickets={toCheck} />
      <TicketNumbers today={today} board={board.data} mayAssign={canManageTickets(user)} />
      <NextTickets tickets={next} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
