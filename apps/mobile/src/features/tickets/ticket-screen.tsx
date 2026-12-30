import { formatDate, formatDateTime, type TicketDetail } from '@ams/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Facts } from '@/components/ui/facts';
import { QueryState } from '@/components/ui/query-state';
import { Screen } from '@/components/ui/screen';
import { Section } from '@/components/ui/section';
import { Text } from '@/components/ui/text';
import { useCan, useUser } from '@/features/auth/session';
import { useLocalName } from '@/features/setup/use-master';
import { ApprovalCard } from './approval-card';
import { EarlierSolutions } from './earlier-solutions';
import { ReportFacts } from './report-facts';
import { ReportForm } from './report-form';
import { useTicket } from './ticket-api';
import { TicketActions } from './ticket-actions';
import { TicketBadges } from './ticket-badges';
import { TicketPhotos } from './ticket-photos';
import { TicketTimeline } from './ticket-timeline';
import { useDuration, useTimeLeft } from './use-ticket-time';

interface TicketScreenProps {
  ticketNo: string;
  /** The ticket was sent just now, but not its photo. */
  photoFailed: boolean;
}

export function TicketScreen({ ticketNo, photoFailed }: TicketScreenProps) {
  const t = useTranslations('tickets');
  const user = useUser();
  const query = useTicket(ticketNo);
  const ticket = query.data;
  if (!ticket) {
    return (
      <Screen hasHeader>
        <QueryState query={query} />
      </Screen>
    );
  }
  const mayEdit = ticket.actions.includes('EDIT_REPORT');
  const hasPhoto = ticket.photos.some(({ type }) => type === 'PROBLEM');
  return (
    <Screen hasHeader onRefresh={() => query.refetch()}>
      <Heading ticket={ticket} />
      {photoFailed && !hasPhoto && <Alert>{t('photoFailed')}</Alert>}
      <ApprovalCard ticket={ticket} />
      <TicketActions ticket={ticket} />
      <Information ticket={ticket} />
      <TicketPhotos
        ticket={ticket}
        type="PROBLEM"
        canAdd={ticket.status !== 'CLOSED' && ticket.raisedBy.id === user.id}
      />
      <EarlierSolutions ticket={ticket} />
      <TicketPhotos ticket={ticket} type="BEFORE" canAdd={mayEdit} canRemove={mayEdit} />
      <TicketPhotos ticket={ticket} type="AFTER" canAdd={mayEdit} canRemove={mayEdit} />
      {mayEdit && ticket.report ? (
        <ReportForm ticket={ticket} report={ticket.report} />
      ) : (
        <Report ticket={ticket} />
      )}
      <TicketTimeline logs={ticket.logs} />
    </Screen>
  );
}

function Heading({ ticket }: { ticket: TicketDetail }) {
  const localName = useLocalName();
  const { text: time, isLate } = useTimeLeft()(ticket);
  return (
    <View style={styles.heading}>
      <Text size="xl" weight="bold" accessibilityRole="header">
        {ticket.asset.name}, {localName(ticket.problem)}
      </Text>
      <Text color="inkMuted">{ticket.ticketNo}</Text>
      <Text weight="semibold" color={isLate ? 'dangerInk' : 'inkMuted'}>
        {time}
      </Text>
      <TicketBadges ticket={ticket} />
    </View>
  );
}

function Information({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations();
  const can = useCan();
  const duration = useDuration();
  const { asset, waitingUntil } = ticket;
  return (
    <Section title={t('tickets.ticket')}>
      <Facts
        rows={[
          [t('tickets.description'), ticket.description],
          [t('assets.code'), asset.assetCode],
          [
            t('tickets.place'),
            [ticket.department.name, asset.location ?? asset.employee].filter(Boolean).join(', '),
          ],
          [t('tickets.raisedBy'), ticket.raisedBy.name],
          [t('tickets.raisedOn'), formatDateTime(ticket.createdAt)],
          [t('tickets.technician'), ticket.assignedTo?.name ?? t('tickets.nobodyYet')],
          [t('tickets.dueAt'), ticket.status !== 'CLOSED' && formatDateTime(ticket.dueAt)],
          [t('tickets.waitedFor'), ticket.waitingMinutes > 0 && duration(ticket.waitingMinutes)],
          [
            t('tickets.waitingFor'),
            [
              ticket.waitingNote,
              waitingUntil && t('tickets.until', { date: formatDate(waitingUntil) }),
            ]
              .filter(Boolean)
              .join(', '),
          ],
        ]}
      />
      {can('assets.view') && (
        <Button
          variant="outline"
          label={t('assets.information')}
          onPress={() =>
            router.push({ pathname: '/asset/[code]', params: { code: asset.assetCode } })
          }
        />
      )}
    </Section>
  );
}

function Report({ ticket: { report, actions } }: { ticket: TicketDetail }) {
  const t = useTranslations('tickets');
  const can = useCan();
  if (!report?.workDone && !report?.diagnosis) return null;
  // The approval card shows it already.
  if (actions.includes('DECIDE')) return null;
  return (
    <Section title={t('reportTitle', { reportNo: report.reportNo })}>
      <ReportFacts report={report} hasCosts={can('service_reports.view')} />
    </Section>
  );
}

const styles = StyleSheet.create({ heading: { gap: 4 } });
