import {
  INTERVAL_UNITS,
  scheduleSchema,
  type IntervalUnit,
  type ScheduleRow,
  type TicketPerson,
} from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { TextArea } from '@/components/ui/text-area';
import { TextField } from '@/components/ui/text-field';
import { AssetPicker, type PickedAsset } from '@/features/assets/asset-picker';
import { api } from '@/lib/api-client';
import { today } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';
import { SCHEDULES_PATH, useRefreshSchedules, useServiceTechnicians } from './maintenance-api';

interface FormValues {
  assetId: string;
  title: string;
  instructions: string;
  every: string;
  unit: IntervalUnit;
  nextOn: string;
  technicianId: string;
  isActive: boolean;
}

interface ScheduleDialogProps {
  /** Null for a new one. */
  schedule: ScheduleRow | null;
  onClose: () => void;
}

/** FR-27 */
export function ScheduleDialog({ schedule, onClose }: ScheduleDialogProps) {
  const t = useTranslations('maintenance');
  const tc = useTranslations('common');
  const { data: technicians } = useServiceTechnicians();
  return (
    <Dialog title={t(schedule ? 'edit' : 'new')} onClose={onClose}>
      {/* A select box can only show a saved value it has an option for, so the form waits. */}
      {technicians ? (
        <ScheduleForm schedule={schedule} technicians={technicians} onClose={onClose} />
      ) : (
        <p role="status">{tc('loading')}</p>
      )}
    </Dialog>
  );
}

function ScheduleForm({
  schedule,
  technicians,
  onClose,
}: ScheduleDialogProps & { technicians: TicketPerson[] }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const refresh = useRefreshSchedules();
  const [asset, setAsset] = useState<PickedAsset | null>(null);
  const { register, handleSubmit, formState, getValues, setValue } = useForm<FormValues>({
    resolver: zodResolver(scheduleSchema) as unknown as Resolver<FormValues>,
    defaultValues: {
      assetId: schedule?.asset.id ?? '',
      title: schedule?.title ?? '',
      instructions: schedule?.instructions ?? '',
      every: String(schedule?.every ?? 3),
      unit: schedule?.unit ?? 'MONTH',
      nextOn: schedule?.nextOn ?? today(),
      technicianId: schedule?.technician?.id ?? '',
      isActive: schedule?.isActive ?? true,
    },
  });
  const fieldError = useFieldError(formState.errors, getValues);
  const save = useMutation({
    mutationFn: (body: FormValues) =>
      schedule
        ? api(`${SCHEDULES_PATH}/${schedule.id}`, { method: 'PUT', body })
        : api(SCHEDULES_PATH, { method: 'POST', body }),
    onSuccess: async () => {
      await refresh();
      onClose();
    },
  });
  const saved = schedule?.technician;
  const people = technicians.map(({ id, name, title }) => ({
    value: id,
    label: `${name}, ${title}`,
  }));
  if (saved && !people.some(({ value }) => value === saved.id)) {
    people.push({ value: saved.id, label: saved.name });
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit((values) => save.mutate(values))}
    >
      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      {schedule ? (
        <p className="text-[15px]">
          <b>{schedule.asset.name}</b>, {schedule.asset.assetCode}
        </p>
      ) : (
        <AssetPicker
          label={t('assets.asset')}
          placeholder={t('gatePass.assetPlaceholder')}
          hint={fieldError('assetId') ?? t('transfer.assetHint')}
          changeLabel={t('gatePass.changeAsset')}
          value={asset}
          onChange={(value) => {
            setAsset(value);
            setValue('assetId', value?.id ?? '', { shouldValidate: formState.isSubmitted });
          }}
        />
      )}
      <TextField
        label={t('maintenance.what')}
        placeholder={t('maintenance.whatExample')}
        maxLength={150}
        error={fieldError('title')}
        {...register('title')}
      />
      <div className="grid items-start gap-4 sm:grid-cols-3">
        <TextField
          label={t('maintenance.every')}
          inputMode="numeric"
          error={fieldError('every')}
          {...register('every')}
        />
        <SelectField
          label={t('maintenance.unit')}
          options={INTERVAL_UNITS.map((value) => ({
            value,
            label: t(`maintenance.units.${value}`),
          }))}
          {...register('unit')}
        />
        <TextField
          type="date"
          label={t('maintenance.nextOn')}
          error={fieldError('nextOn')}
          {...register('nextOn')}
        />
      </div>
      <SelectField
        label={t('maintenance.technician')}
        placeholder={t('maintenance.noTechnician')}
        options={people}
        {...register('technicianId')}
      />
      <TextArea
        label={t('maintenance.instructions')}
        maxLength={500}
        {...register('instructions')}
      />
      <Checkbox label={t('maintenance.isActive')} {...register('isActive')} />
      <p className="text-sm text-ink-muted">{t('maintenance.howItWorks')}</p>
      <FormActions isSaving={save.isPending} onCancel={onClose} />
    </form>
  );
}
