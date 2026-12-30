import { useTranslations } from 'use-intl';
import { Section } from '@/components/ui/section';
import { useWaitingTransfers } from './transfer-api';
import { TransferCard } from './transfer-card';

/**
 * MB-11: handovers that wait for this user. With a code only the one of that asset, so scanning the
 * sticker is the way to confirm it. Hidden when there are none.
 */
export function WaitingTransfers({ assetCode }: { assetCode?: string }) {
  const t = useTranslations('dashboard');
  const { data = [] } = useWaitingTransfers();
  const transfers = data.filter(({ asset }) => !assetCode || asset.assetCode === assetCode);
  if (transfers.length === 0) return null;
  return (
    <Section isImportant title={t('waitingRequests')}>
      {transfers.map((transfer) => (
        <TransferCard key={transfer.id} transfer={transfer} />
      ))}
    </Section>
  );
}
