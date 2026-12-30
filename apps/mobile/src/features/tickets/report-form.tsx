import {
  ApiError,
  EMPTY_REPORT_PART,
  formatMoney,
  reportPartOptions,
  reportTotal,
  toReportForm,
  type ReportFormValues,
  type ReportPartOption,
  type ServiceReport,
  type TicketDetail,
} from '@ams/shared';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { QueryState } from '@/components/ui/query-state';
import { Section } from '@/components/ui/section';
import { Text } from '@/components/ui/text';
import { TextArea } from '@/components/ui/text-area';
import { TextField } from '@/components/ui/text-field';
import { useUser } from '@/features/auth/session';
import { outbox } from '@/features/offline/outbox';
import { reportDrafts } from '@/features/offline/report-drafts';
import { useColors } from '@/features/preferences/preferences-provider';
import { useStockOptions } from '@/features/stock/stock-api';
import { useErrorMessage } from '@/lib/use-error-message';
import { checkReport } from './check-report';
import { NoteSheet } from '@/components/note-sheet';
import { PartFields } from './part-fields';
import { ticketStepPath, useSaveReport } from './ticket-api';

interface ReportFormProps {
  ticket: TicketDetail;
  report: ServiceReport;
}

/** MB-07. Saved as often as the technician likes. Finishing sends it to the user. */
export function ReportForm({ ticket, report }: ReportFormProps) {
  const t = useTranslations('tickets');
  const parts = useStockOptions();
  return (
    <Section title={t('reportTitle', { reportNo: report.reportNo })}>
      {parts.data ? (
        <Form
          ticket={ticket}
          report={report}
          options={reportPartOptions(parts.data, report.parts)}
        />
      ) : (
        <QueryState query={parts} />
      )}
    </Section>
  );
}

function Form({ ticket, report, options }: ReportFormProps & { options: ReportPartOption[] }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const { id: userId } = useUser();
  const [savedValues, setSavedValues] = useState(
    () => outbox.reportOf(userId, ticket.id) ?? toReportForm(report),
  );
  // Typed the last time and not saved.
  const [draft] = useState(() => reportDrafts.read(userId, ticket.id));
  const [values, setValues] = useState(draft ?? savedValues);
  const [tried, setTried] = useState<'save' | 'finish' | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const save = useSaveReport(ticket);

  const isChanged = JSON.stringify(values) !== JSON.stringify(savedValues);
  useEffect(() => {
    reportDrafts.save(userId, ticket.id, isChanged ? values : null);
  }, [userId, ticket.id, isChanged, values]);

  const { problems } = checkReport(values, tried === 'finish');
  const problemText = (path: string) =>
    tried && problems[path] ? t(`form.${problems[path]}`) : undefined;
  const missingPartId = save.error instanceof ApiError ? save.error.fields.partId : undefined;

  const set = (change: Partial<ReportFormValues>) => setValues({ ...values, ...change });
  const setPart = (index: number, part: ReportFormValues['parts'][number]) =>
    set({ parts: values.parts.with(index, part) });
  const submit = (isFinishing: boolean) => {
    setTried(isFinishing ? 'finish' : 'save');
    const { input } = checkReport(values, isFinishing);
    if (!input) return;
    save.mutate({ input, values, isFinishing, onSaved: () => setSavedValues(values) });
  };

  return (
    <>
      {draft && isChanged && <Notice>{t('mobile.draftBack')}</Notice>}
      <TextArea
        label={t('tickets.diagnosis')}
        error={problemText('diagnosis')}
        maxLength={2000}
        value={values.diagnosis}
        onChangeText={(diagnosis) => set({ diagnosis })}
      />
      <TextArea
        label={t('tickets.workDone')}
        error={problemText('workDone')}
        maxLength={2000}
        value={values.workDone}
        onChangeText={(workDone) => set({ workDone })}
      />
      {values.parts.length > 0 && <Text weight="bold">{t('tickets.partsUsed')}</Text>}
      {values.parts.map((part, index) => (
        <PartFields
          // Every field gets its value from here, so the place in the list is enough.
          key={index}
          number={index + 1}
          part={part}
          options={options}
          errors={{
            description: problemText(`parts.${index}.description`),
            quantity:
              problemText(`parts.${index}.quantity`) ??
              (missingPartId && missingPartId === part.partId
                ? t('tickets.notInStore')
                : undefined),
            unitPrice: problemText(`parts.${index}.unitPrice`),
          }}
          onChange={(changed) => setPart(index, changed)}
          onRemove={() => set({ parts: values.parts.toSpliced(index, 1) })}
        />
      ))}
      <Button
        variant="outline"
        label={t('tickets.addPart')}
        onPress={() => set({ parts: [...values.parts, EMPTY_REPORT_PART] })}
      />
      <TextField
        selectTextOnFocus
        inputMode="decimal"
        label={t('tickets.labourCost')}
        error={problemText('labourCost')}
        value={values.labourCost}
        onChangeText={(labourCost) => set({ labourCost })}
      />
      <TextField
        selectTextOnFocus
        inputMode="decimal"
        label={t('tickets.otherCost')}
        error={problemText('otherCost')}
        value={values.otherCost}
        onChangeText={(otherCost) => set({ otherCost })}
      />
      <TextField
        label={t('tickets.otherCostNote')}
        placeholder={t('tickets.otherCostExample')}
        error={problemText('otherCostNote')}
        maxLength={100}
        value={values.otherCostNote}
        onChangeText={(otherCostNote) => set({ otherCostNote })}
      />
      <Total values={values} vendorCost={report.vendorCost} />
      <ApprovalNote ticket={ticket} />
      {tried && Object.keys(problems).length > 0 && <Alert>{t('mobile.checkForm')}</Alert>}
      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      {save.isSuccess && !isChanged && (
        <Notice>{t(save.data ? 'common.saved' : 'mobile.reportKept')}</Notice>
      )}
      {ticket.needsApproval && isChanged && <Text color="inkMuted">{t('tickets.saveFirst')}</Text>}
      <Button
        variant="outline"
        label={t('tickets.saveReport')}
        isLoading={save.isPending}
        onPress={() => submit(false)}
      />
      {ticket.needsApproval ? (
        // What is asked for is the saved amount, so save first.
        <Button
          label={t('tickets.askApproval')}
          disabled={isChanged || save.isPending}
          onPress={() => setIsAsking(true)}
        />
      ) : (
        <Button
          label={t('tickets.finish')}
          isLoading={save.isPending}
          onPress={() => submit(true)}
        />
      )}
      {isAsking && (
        <NoteSheet
          path={ticketStepPath(ticket.id, 'ask-approval')}
          title={t('tickets.askTitle', { amount: formatMoney(report.totalCost) })}
          label={t('tickets.askNote')}
          saveLabel={t('tickets.askApproval')}
          isRequired={false}
          onClose={() => setIsAsking(false)}
        />
      )}
    </>
  );
}

function Total({ values, vendorCost }: { values: ReportFormValues; vendorCost: string }) {
  const t = useTranslations('tickets');
  const colors = useColors();
  return (
    <View style={[styles.total, { borderTopColor: colors.lineStrong }]}>
      {Number(vendorCost) > 0 && (
        <View style={styles.line}>
          <Text>{t('vendorCost')}</Text>
          <Text>৳{formatMoney(vendorCost)}</Text>
        </View>
      )}
      <View style={styles.line}>
        <Text size="lg" weight="bold">
          {t('total')}
        </Text>
        <Text size="lg" weight="bold">
          ৳{formatMoney(reportTotal(values, vendorCost))}
        </Text>
      </View>
    </View>
  );
}

function ApprovalNote({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations('tickets');
  const { approval, needsApproval } = ticket;
  const facts = approval && {
    name: approval.decidedBy?.name ?? '',
    amount: formatMoney(approval.amount),
  };
  return (
    <>
      {needsApproval && (
        <Alert>{t('needsApproval', { limit: formatMoney(ticket.approvalLimit) })}</Alert>
      )}
      {facts && approval.status === 'REJECTED' && (
        <Alert>{t('rejected', { ...facts, reason: approval.reason ?? '' })}</Alert>
      )}
      {facts && approval.status === 'APPROVED' && !needsApproval && (
        <Notice>{t('approved', facts)}</Notice>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  total: { borderTopWidth: 2, paddingTop: 12, gap: 4 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
});
