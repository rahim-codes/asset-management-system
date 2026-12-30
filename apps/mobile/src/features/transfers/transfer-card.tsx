import { formatDate, type TransferPlace, type TransferRow } from '@ams/shared';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { useTranslations } from 'use-intl';
import { NoteSheet } from '@/components/note-sheet';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { Facts } from '@/components/ui/facts';
import { Text } from '@/components/ui/text';
import { useErrorMessage } from '@/lib/use-error-message';
import { useStep } from '@/lib/use-step';
import { TRANSFERS_PATH } from './transfer-api';

/** "Dyeing, Floor 2, Mitu Rani", or "IT, in stock". */
export function usePlaceText() {
  const t = useTranslations('transfer');
  return ({ department, location, employee, isStock }: TransferPlace & { isStock?: boolean }) =>
    [department, location, isStock ? t('inStock') : employee].filter(Boolean).join(', ');
}

/** One handover, with what this user can do about it. */
export function TransferCard({ transfer }: { transfer: TransferRow }) {
  const t = useTranslations('transfer');
  const placeText = usePlaceText();
  const { asset, transferNo, createdAt, requestedBy, decisionNote } = transfer;
  return (
    <Card style={styles.card}>
      <Text size="sm" color="inkMuted">
        {transferNo}, {formatDate(createdAt)}
      </Text>
      <Text weight="bold">
        {asset.name}, {asset.assetCode}
      </Text>
      <Facts
        rows={[
          [t('from'), placeText(transfer.from)],
          [t('to'), placeText(transfer.to)],
          [t('reason'), transfer.reason],
          [t('requestedBy'), requestedBy],
          [t('decisionNote'), decisionNote],
        ]}
      />
      <TransferActions transfer={transfer} />
    </Card>
  );
}

function TransferActions({ transfer: { id, transferNo, actions } }: { transfer: TransferRow }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const [open, setOpen] = useState<'reject' | 'cancel' | null>(null);
  const path = `${TRANSFERS_PATH}/${id}`;
  const decide = useStep(`${path}/decide`);
  const receive = useStep(`${path}/receive`);
  const cancel = useStep(`${path}/cancel`);
  const isBusy = [decide, receive, cancel].some(({ isPending }) => isPending);
  const error = [decide, receive, cancel].find((step) => step.isError)?.error;
  return (
    <>
      {error && <Alert>{errorMessage(error)}</Alert>}
      {actions.includes('RECEIVE') && (
        <Button
          label={t('transfer.receive')}
          isLoading={receive.isPending}
          disabled={isBusy}
          onPress={() => receive.mutate()}
        />
      )}
      {actions.includes('DECIDE') && (
        <>
          <Button
            label={t('control.approve')}
            isLoading={decide.isPending}
            disabled={isBusy}
            onPress={() => decide.mutate({ isApproved: true })}
          />
          <Button
            variant="danger"
            label={t('control.reject')}
            disabled={isBusy}
            onPress={() => setOpen('reject')}
          />
        </>
      )}
      {actions.includes('CANCEL') && (
        <Button
          variant="link"
          label={t('transfer.cancelRequest')}
          disabled={isBusy}
          onPress={() => setOpen('cancel')}
        />
      )}
      {open === 'reject' && (
        <NoteSheet
          path={`${path}/decide`}
          title={t('control.rejectTitle', { label: transferNo })}
          label={t('control.rejectReason')}
          saveLabel={t('control.reject')}
          toBody={(note) => ({ isApproved: false, note })}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'cancel' && (
        <ConfirmSheet
          title={`${t('transfer.cancelRequest')}: ${transferNo}`}
          confirmLabel={t('transfer.cancelRequest')}
          onConfirm={() => cancel.mutate()}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({ card: { gap: 12 } });
