import { formatMoney, type TicketDetail } from '@ams/shared';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Section } from '@/components/ui/section';
import { Text } from '@/components/ui/text';
import { useErrorMessage } from '@/lib/use-error-message';
import { NoteSheet } from '@/components/note-sheet';
import { ReportFacts } from './report-facts';
import { ticketStepPath, useTicketStep } from './ticket-api';

/** MB-08: what the repair costs and why, then yes or no. */
export function ApprovalCard({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations('tickets');
  const errorMessage = useErrorMessage();
  const [isRejecting, setIsRejecting] = useState(false);
  const approve = useTicketStep(ticket.id, 'decide');
  const { approval, report } = ticket;
  if (!approval || !ticket.actions.includes('DECIDE')) return null;
  return (
    <Section isImportant title={t('approveTitle', { amount: formatMoney(approval.amount) })}>
      <Text color="inkMuted">
        {t('askedBy', {
          name: approval.requestedBy.name,
          limit: formatMoney(ticket.approvalLimit),
        })}
      </Text>
      {approval.note && <Text>{approval.note}</Text>}
      {report && <ReportFacts report={report} hasCosts />}
      {approve.isError && <Alert>{errorMessage(approve.error)}</Alert>}
      <Button
        label={t('approve')}
        isLoading={approve.isPending}
        onPress={() => approve.mutate({ isApproved: true })}
      />
      <Button
        variant="danger"
        label={t('reject')}
        disabled={approve.isPending}
        onPress={() => setIsRejecting(true)}
      />
      {isRejecting && (
        <NoteSheet
          path={ticketStepPath(ticket.id, 'decide')}
          title={t('rejectTitle')}
          label={t('rejectReason')}
          saveLabel={t('reject')}
          toBody={(reason) => ({ isApproved: false, reason })}
          onClose={() => setIsRejecting(false)}
        />
      )}
    </Section>
  );
}
