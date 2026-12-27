import { SCRAP_REASONS, type AssetDetail, type ScrapReason, type ScrapRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { TextArea } from '@/components/ui/text-area';
import { TextField } from '@/components/ui/text-field';
import { AssetPicker, type PickedAsset } from '@/features/assets/asset-picker';
import { today } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { SCRAPS_PATH, useControlStep } from './control-api';

interface ScrapDialogProps {
  /** Set when it opens from the page of this asset. */
  asset?: AssetDetail;
  onDone?: () => void;
  onClose: () => void;
}

/** FR-32: asks to take an asset out of use. */
export function ScrapDialog({ asset: known, onDone, onClose }: ScrapDialogProps) {
  const t = useTranslations('scrap');
  const tg = useTranslations('gatePass');
  const tc = useTranslations('common');
  const errorMessage = useErrorMessage();
  const [asset, setAsset] = useState<PickedAsset | null>(known ?? null);
  const [reason, setReason] = useState<ScrapReason | ''>('');
  const [note, setNote] = useState('');
  const send = useControlStep(SCRAPS_PATH, {
    onDone: () => {
      onClose();
      onDone?.();
    },
  });
  return (
    <Dialog title={t('new')} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (asset) send.mutate({ assetId: asset.id, reason, note });
        }}
      >
        {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
        {known ? (
          <p className="text-[15px]">
            <b>{known.name}</b>, {known.assetCode}
          </p>
        ) : (
          <AssetPicker
            label={t('asset')}
            placeholder={tg('assetPlaceholder')}
            hint={t('assetHint')}
            changeLabel={tg('changeAsset')}
            value={asset}
            onChange={setAsset}
          />
        )}
        <SelectField
          required
          label={t('reason')}
          placeholder={tc('choose')}
          options={SCRAP_REASONS.map((value) => ({ value, label: t(`reasons.${value}`) }))}
          value={reason}
          onChange={(event) => setReason(event.target.value as ScrapReason)}
        />
        <TextArea
          required={reason === 'OTHER'}
          maxLength={500}
          label={t(reason === 'OTHER' ? 'noteNeeded' : 'note')}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <p className="text-sm text-ink-muted">{t('howItWorks')}</p>
        <FormActions isSaving={send.isPending} onCancel={onClose} saveLabel={t('askForIt')} />
      </form>
    </Dialog>
  );
}

export function SaleDialog({ scrap, onClose }: { scrap: ScrapRow; onClose: () => void }) {
  const t = useTranslations('scrap');
  const errorMessage = useErrorMessage();
  const [price, setPrice] = useState(scrap.salePrice ?? '');
  const [buyer, setBuyer] = useState(scrap.buyer ?? '');
  const [soldOn, setSoldOn] = useState(scrap.soldOn ?? today());
  const save = useControlStep(`${SCRAPS_PATH}/${scrap.id}/sale`, {
    method: 'PUT',
    onDone: onClose,
  });
  return (
    <Dialog title={t('saleTitle')} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate({ price: price.replaceAll(',', ''), buyer, soldOn });
        }}
      >
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
        <p className="text-[15px]">
          <b>{scrap.asset.name}</b>, {scrap.asset.assetCode}
        </p>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField
            required
            inputMode="decimal"
            label={t('salePrice')}
            hint={t('salePriceHint')}
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
          <TextField
            required
            type="date"
            max={today()}
            label={t('soldOn')}
            value={soldOn}
            onChange={(event) => setSoldOn(event.target.value)}
          />
        </div>
        <TextField
          maxLength={150}
          label={t('buyer')}
          value={buyer}
          onChange={(event) => setBuyer(event.target.value)}
        />
        <FormActions isSaving={save.isPending} onCancel={onClose} />
      </form>
    </Dialog>
  );
}
