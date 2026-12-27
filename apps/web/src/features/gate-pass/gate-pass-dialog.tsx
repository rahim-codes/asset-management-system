import { gatePassSchema, sendToVendorSchema, type GatePassRow } from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { AssetPicker, type PickedAsset } from '@/features/assets/asset-picker';
import { useCan } from '@/features/auth/use-session';
import { useLocalName, useMasterOptions } from '@/features/setup/use-master';
import { useRefreshTickets } from '@/features/tickets/ticket-api';
import { api } from '@/lib/api-client';
import { today } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';
import { GATE_PASS_ASSETS, GATE_PASS_PATH, useVendorTickets, VENDOR_PATH } from './gate-pass-api';

const EMPTY = {
  assetId: '',
  reason: '',
  ticketId: '',
  quotedCost: '',
  supplierId: '',
  itemNote: '',
  carriedBy: '',
  returnBy: '',
};
type FormValues = typeof EMPTY;

/** A repair starts from its ticket. Everything else starts from an asset and a reason. */
const KINDS = {
  repair: { schema: sendToVendorSchema, path: VENDOR_PATH, title: 'sendTitle', save: 'send' },
  other: { schema: gatePassSchema, path: GATE_PASS_PATH, title: 'newTitle', save: 'create' },
} as const;

interface Props {
  kind: keyof typeof KINDS;
  /** Set when the dialog opens from the page of this ticket. */
  ticketId?: string;
  onDone?: (gatePassNo: string) => void;
  onClose: () => void;
}

export function GatePassDialog({ kind, ticketId, onDone, onClose }: Props) {
  const t = useTranslations('gatePass');
  const tc = useTranslations('common');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const refresh = useRefreshTickets();
  const { schema, path, title, save } = KINDS[kind];
  const isRepair = kind === 'repair';
  const [asset, setAsset] = useState<PickedAsset | null>(null);
  const { data: suppliers = [] } = useMasterOptions('suppliers');
  const { data: tickets = [] } = useVendorTickets(isRepair && !ticketId);
  const { register, handleSubmit, formState, getValues, setValue } = useForm<FormValues>({
    resolver: zodResolver(schema as unknown as z.ZodType<FormValues, FormValues>),
    defaultValues: { ...EMPTY, ticketId: ticketId ?? '' },
  });
  const fieldError = useFieldError(formState.errors, getValues);

  const send = useMutation({
    mutationFn: (body: FormValues) =>
      api<Pick<GatePassRow, 'gatePassNo'>>(path, { method: 'POST', body }),
    onSuccess: async ({ gatePassNo }) => {
      await refresh();
      onClose();
      onDone?.(gatePassNo);
    },
  });

  return (
    <Dialog title={t(title)} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit((values) => send.mutate(values))}
      >
        {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
        {isRepair && !ticketId && (
          <SelectField
            label={t('ticket')}
            hint={t('ticketHint')}
            placeholder={tc('choose')}
            options={tickets.map((row) => ({
              value: row.id,
              label: `${row.ticketNo}, ${row.asset.name}, ${localName(row.problem)}`,
            }))}
            error={fieldError('ticketId')}
            {...register('ticketId')}
          />
        )}
        {!isRepair && (
          <>
            <AssetPicker
              label={t('asset')}
              placeholder={t('assetPlaceholder')}
              hint={t('assetHint')}
              changeLabel={t('changeAsset')}
              source={GATE_PASS_ASSETS}
              value={asset}
              onChange={(picked) => {
                setAsset(picked);
                setValue('assetId', picked?.id ?? '', { shouldValidate: formState.isSubmitted });
              }}
            />
            {!asset && fieldError('assetId') && (
              <p className="-mt-2 text-sm text-danger-ink">{fieldError('assetId')}</p>
            )}
            <TextField
              label={t('reason')}
              placeholder={t('reasonExample')}
              error={fieldError('reason')}
              {...register('reason')}
            />
          </>
        )}
        <SelectField
          label={t(isRepair ? 'vendor' : 'goingTo')}
          placeholder={tc('choose')}
          options={suppliers
            .filter(({ isVendor }) => isVendor || !isRepair)
            .map(({ id, name }) => ({ value: id, label: name }))}
          error={fieldError('supplierId')}
          {...register('supplierId')}
        />
        <TextField
          label={t('itemNote')}
          placeholder={t('itemNoteExample')}
          error={fieldError('itemNote')}
          {...register('itemNote')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('carriedBy')}
            error={fieldError('carriedBy')}
            {...register('carriedBy')}
          />
          <TextField
            type="date"
            min={today()}
            label={t('returnBy')}
            error={fieldError('returnBy')}
            {...register('returnBy')}
          />
        </div>
        {isRepair && (
          <TextField
            inputMode="decimal"
            label={t('quotedCost')}
            hint={can('service_reports.approve') ? t('approvesToo') : undefined}
            error={fieldError('quotedCost')}
            {...register('quotedCost')}
          />
        )}
        <FormActions isSaving={send.isPending} onCancel={onClose} saveLabel={t(save)} />
      </form>
    </Dialog>
  );
}
