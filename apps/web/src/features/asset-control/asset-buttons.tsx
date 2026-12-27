import type { AssetDetail } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth/use-session';
import { ScrapDialog } from './scrap-dialogs';
import { TransferDialog } from './transfer-dialog';

/** On the page of an asset. */
export function AssetControlButtons({ asset }: { asset: AssetDetail }) {
  const t = useTranslations();
  const can = useCan();
  const router = useRouter();
  const [open, setOpen] = useState<'transfer' | 'scrap' | null>(null);
  if (asset.status === 'SCRAPPED') return null;
  const close = () => setOpen(null);
  return (
    <>
      {can('transfer.add') && (
        <Button variant="outline" onClick={() => setOpen('transfer')}>
          {t('transfer.action')}
        </Button>
      )}
      {can('scrap.add') && (
        <Button variant="outline" onClick={() => setOpen('scrap')}>
          {t('scrap.action')}
        </Button>
      )}
      {open === 'transfer' && <TransferDialog asset={asset} onClose={close} />}
      {open === 'scrap' && (
        <ScrapDialog asset={asset} onDone={() => router.push('/scrap')} onClose={close} />
      )}
    </>
  );
}
