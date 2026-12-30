import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { QueryState } from '@/components/ui/query-state';
import { Screen } from '@/components/ui/screen';
import { SelectField } from '@/components/ui/select-field';
import { Text } from '@/components/ui/text';
import { useTransfers } from './transfer-api';
import { TransferCard } from './transfer-card';

const SHOWN = ['PENDING', 'APPROVED', 'DONE'] as const;

/** All handovers this user may see. A new one begins on the page of its asset. */
export function TransfersScreen() {
  const t = useTranslations();
  const [status, setStatus] = useState<(typeof SHOWN)[number]>('PENDING');
  const transfers = useTransfers(status);
  return (
    <Screen hasHeader onRefresh={() => transfers.refetch()}>
      <Text color="inkMuted">{t('mobile.transferHint')}</Text>
      <SelectField
        label={t('mobile.show')}
        placeholder={t('common.choose')}
        options={SHOWN.map((value) => ({ value, label: t(`transfer.statuses.${value}`) }))}
        value={status}
        onChange={(value) => setStatus(value as typeof status)}
      />
      {!transfers.data && <QueryState query={transfers} />}
      {transfers.data?.items.length === 0 && (
        <Text color="inkMuted">{t('common.nothingFound')}</Text>
      )}
      {transfers.data?.items.map((transfer) => (
        <TransferCard key={transfer.id} transfer={transfer} />
      ))}
    </Screen>
  );
}
