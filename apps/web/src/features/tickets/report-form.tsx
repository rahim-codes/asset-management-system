import {
  serviceReportSchema,
  type ServiceReport,
  type ServiceReportInput,
  type StockOption,
  type TicketDetail,
} from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFieldArray, useForm, useWatch, type Control } from 'react-hook-form';
import type { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextArea } from '@/components/ui/text-area';
import { TextField } from '@/components/ui/text-field';
import { useStockOptions } from '@/features/parts-stock/stock-api';
import { useLocalName } from '@/features/setup/use-master';
import { api, ApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { NoteDialog } from './step-dialogs';
import { TICKETS_PATH, useRefreshTickets } from './ticket-api';
import { TicketPhotos } from './ticket-photos';

type FormValues = z.input<typeof serviceReportSchema>;

const EMPTY_PART = { partId: '', description: '', quantity: '1', unitPrice: '' };

const toFormValues = (report: ServiceReport): FormValues => ({
  diagnosis: report.diagnosis ?? '',
  workDone: report.workDone ?? '',
  labourCost: report.labourCost,
  otherCost: report.otherCost,
  otherCostNote: report.otherCostNote ?? '',
  parts: report.parts.map(({ partId, name, quantity, unitPrice }) => ({
    partId: partId ?? '',
    description: partId ? '' : name,
    quantity,
    unitPrice,
  })),
});

const toNumber = (value: unknown) => Number(value) || 0;
const round = (value: number) => Math.round(value * 100) / 100;

/** FR-17. Saved as often as the technician likes. Finishing sends it to the user. */
export function ReportForm({ ticket, report }: { ticket: TicketDetail; report: ServiceReport }) {
  const t = useTranslations('tickets');
  const { data: parts } = useStockOptions();
  return (
    <section className="flex flex-col gap-5 rounded-lg bg-surface p-6">
      <h2 className="text-lg font-bold">{t('reportTitle', { reportNo: report.reportNo })}</h2>
      {/* A select box can only show a saved part it has an option for. */}
      {parts ? (
        <Form ticket={ticket} report={report} parts={withSaved(parts, report)} />
      ) : (
        <p role="status">{t('loading')}</p>
      )}
      <TicketPhotos ticket={ticket} types={['BEFORE', 'AFTER']} canAdd canRemove />
    </section>
  );
}

/** Keeps a part of this report in the list after it was switched off in Setup. */
type PartOption = Pick<StockOption, 'id' | 'name' | 'nameBn'> & Partial<StockOption>;
const withSaved = (parts: StockOption[], report: ServiceReport): PartOption[] => [
  ...parts,
  ...report.parts.flatMap(({ partId, name, nameBn }) =>
    partId && !parts.some(({ id }) => id === partId) ? [{ id: partId, name, nameBn }] : [],
  ),
];

interface FormProps {
  ticket: TicketDetail;
  report: ServiceReport;
  parts: PartOption[];
}

function Form({ ticket, report, parts }: FormProps) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const refresh = useRefreshTickets();
  const [asks, setAsks] = useState(false);
  const { register, handleSubmit, control, formState, getValues, setError, setValue, reset } =
    useForm<FormValues, unknown, ServiceReportInput>({
      resolver: zodResolver(serviceReportSchema),
      defaultValues: toFormValues(report),
    });
  const { fields, append, remove } = useFieldArray({ control, name: 'parts' });
  const { errors } = formState;
  const rows = useWatch({ control, name: 'parts' });

  const save = useMutation({
    mutationFn: async ({ input, finish }: { input: ServiceReportInput; finish: boolean }) => {
      await api(`${TICKETS_PATH}/${ticket.id}/report`, { method: 'PUT', body: input });
      if (finish) await api(`${TICKETS_PATH}/${ticket.id}/resolve`, { method: 'POST' });
    },
    // Also after a failed finish: the report itself was saved.
    onSettled: () => refresh(),
    onSuccess: () => reset(getValues()),
    onError: (error) => {
      const partId = error instanceof ApiError && error.fields.partId;
      getValues('parts').forEach((row, index) => {
        if (partId && row.partId === partId) {
          setError(`parts.${index}.quantity`, { type: 'stock' });
        }
      });
    },
  });

  const submit = (finish: boolean) =>
    handleSubmit((input) => {
      if (finish && (!input.diagnosis || !input.workDone)) {
        if (!input.diagnosis) setError('diagnosis', { type: 'required' }, { shouldFocus: true });
        if (!input.workDone) setError('workDone', { type: 'required' });
        return;
      }
      save.mutate({ input, finish });
    });
  const textError = (error: { type?: unknown } | undefined) =>
    error && t(error.type === 'required' ? 'form.required' : 'form.invalid');

  return (
    <>
      <form noValidate className="flex flex-col gap-5" onSubmit={submit(false)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextArea
            label={t('tickets.diagnosis')}
            error={textError(errors.diagnosis)}
            {...register('diagnosis')}
          />
          <TextArea
            label={t('tickets.workDone')}
            error={textError(errors.workDone)}
            {...register('workDone')}
          />
        </div>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-[15px] font-bold">{t('tickets.partsUsed')}</legend>
          {fields.map((field, index) => (
            <div
              key={field.id}
              className="grid grid-cols-[1fr_1fr_auto] items-start gap-3 border-b border-line pb-3 sm:grid-cols-[2fr_1fr_1fr_auto]"
            >
              <div className="col-span-3 flex flex-col gap-2 sm:col-span-1">
                <SelectField
                  label={t('tickets.part')}
                  placeholder={t('tickets.partNotInList')}
                  options={parts.map((part) => ({
                    value: part.id,
                    label: part.unit
                      ? t('tickets.partInStore', {
                          part: localName(part),
                          quantity: part.quantity ?? '0',
                          unit: part.unit,
                        })
                      : localName(part),
                  }))}
                  {...register(`parts.${index}.partId`, {
                    onChange: (event) => {
                      const price = parts.find(({ id }) => id === event.target.value)?.lastPrice;
                      if (price) setValue(`parts.${index}.unitPrice`, price);
                    },
                  })}
                />
                {!rows?.[index]?.partId && (
                  <TextField
                    label={t('tickets.partName')}
                    error={errors.parts?.[index]?.description && t('form.required')}
                    {...register(`parts.${index}.description`)}
                  />
                )}
              </div>
              <TextField
                inputMode="decimal"
                label={t('tickets.quantity')}
                error={
                  errors.parts?.[index]?.quantity &&
                  t(
                    errors.parts[index].quantity.type === 'stock'
                      ? 'tickets.notInStore'
                      : 'form.invalid',
                  )
                }
                {...register(`parts.${index}.quantity`)}
              />
              <TextField
                inputMode="decimal"
                label={t('tickets.unitPrice')}
                error={errors.parts?.[index]?.unitPrice && t('form.invalid')}
                {...register(`parts.${index}.unitPrice`)}
              />
              <button
                type="button"
                aria-label={t('tickets.removePart', { number: index + 1 })}
                onClick={() => remove(index)}
                className="mt-8 rounded-md p-2 hover:bg-surface-muted"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
          ))}
          <Button variant="outline" className="self-start" onClick={() => append(EMPTY_PART)}>
            {t('tickets.addPart')}
          </Button>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            inputMode="decimal"
            label={t('tickets.labourCost')}
            error={errors.labourCost && t('form.invalid')}
            {...register('labourCost')}
          />
          <TextField
            inputMode="decimal"
            label={t('tickets.otherCost')}
            error={errors.otherCost && t('form.invalid')}
            {...register('otherCost')}
          />
          <TextField
            label={t('tickets.otherCostNote')}
            placeholder={t('tickets.otherCostExample')}
            error={errors.otherCostNote && t('form.invalid')}
            {...register('otherCostNote')}
          />
        </div>

        <Total control={control} vendorCost={report.vendorCost} />
        <ApprovalNote ticket={ticket} />
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
        <div className="flex flex-wrap items-center gap-2.5">
          <Button type="submit" variant="outline" isLoading={save.isPending}>
            {t('tickets.saveReport')}
          </Button>
          {ticket.needsApproval ? (
            // What is asked for is the saved amount, so save first.
            <Button disabled={formState.isDirty || save.isPending} onClick={() => setAsks(true)}>
              {t('tickets.askApproval')}
            </Button>
          ) : (
            <Button isLoading={save.isPending} onClick={() => void submit(true)()}>
              {t('tickets.finish')}
            </Button>
          )}
          <span role="status" className="text-[15px] text-ink-muted">
            {save.isSuccess && !formState.isDirty && t('common.saved')}
            {ticket.needsApproval && formState.isDirty && t('tickets.saveFirst')}
          </span>
        </div>
      </form>
      {asks && (
        <NoteDialog
          ticket={ticket}
          step="ask-approval"
          title={t('tickets.askTitle', { amount: formatMoney(report.totalCost) })}
          label={t('tickets.askNote')}
          saveLabel={t('tickets.askApproval')}
          isRequired={false}
          toBody={(note) => ({ note })}
          onClose={() => setAsks(false)}
        />
      )}
    </>
  );
}

interface TotalProps {
  control: Control<FormValues, unknown, ServiceReportInput>;
  /** Comes from the gate pass, so the technician can not change it. */
  vendorCost: string;
}

function Total({ control, vendorCost }: TotalProps) {
  const t = useTranslations('tickets');
  const [parts, labourCost, otherCost] = useWatch({
    control,
    name: ['parts', 'labourCost', 'otherCost'],
  });
  const total = (parts ?? []).reduce(
    (sum, { quantity, unitPrice }) => sum + round(toNumber(quantity) * toNumber(unitPrice)),
    toNumber(labourCost) + toNumber(otherCost) + toNumber(vendorCost),
  );
  return (
    <div className="border-t-2 border-line-strong pt-3">
      {toNumber(vendorCost) > 0 && (
        <p className="mb-1 flex justify-between text-[15px]">
          {t('vendorCost')}
          <span className="tabular-nums">৳{formatMoney(vendorCost)}</span>
        </p>
      )}
      <p className="flex justify-between text-lg font-bold">
        {t('total')}
        <output className="tabular-nums">৳{formatMoney(round(total))}</output>
      </p>
    </div>
  );
}

function ApprovalNote({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations('tickets');
  const { approval } = ticket;
  return (
    <>
      {ticket.needsApproval && (
        <Alert>{t('needsApproval', { limit: formatMoney(ticket.approvalLimit) })}</Alert>
      )}
      {approval?.status === 'REJECTED' && (
        <Alert>
          {t('rejected', {
            name: approval.decidedBy?.name ?? '',
            amount: formatMoney(approval.amount),
            reason: approval.reason ?? '',
          })}
        </Alert>
      )}
      {approval?.status === 'APPROVED' && !ticket.needsApproval && (
        <p className="rounded-md bg-brand-soft px-3 py-2.5 text-[15px] text-brand-ink">
          {t('approved', {
            name: approval.decidedBy?.name ?? '',
            amount: formatMoney(approval.amount),
          })}
        </p>
      )}
    </>
  );
}
