import { stockMoveSchema, type StockMoveInput } from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { FilterTabs } from '@/components/ui/tabs';
import { TextField } from '@/components/ui/text-field';
import { useLocalName, useMasterOptions } from '@/features/setup/use-master';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';
import { STOCK_PATH, useRefreshStock, useStockOptions } from './stock-api';

type FormValues = z.input<typeof stockMoveSchema>;

const emptyForm = (type: FormValues['type']): FormValues => ({
  type,
  partId: '',
  quantity: '',
  unitPrice: '',
  supplierId: '',
  note: '',
});

/** FR-19: parts that came in, or were taken without a ticket. */
export function RecordStock() {
  const t = useTranslations('stock');
  const tc = useTranslations('common');
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const refresh = useRefreshStock();
  const { data: parts = [] } = useStockOptions();
  const { data: suppliers = [] } = useMasterOptions('suppliers');
  const { register, handleSubmit, formState, getValues, control, reset } = useForm<
    FormValues,
    unknown,
    StockMoveInput
  >({ resolver: zodResolver(stockMoveSchema), defaultValues: emptyForm('OUT') });
  const fieldError = useFieldError(formState.errors, getValues);
  const [type, partId] = useWatch({ control, name: ['type', 'partId'] });
  const part = parts.find(({ id }) => id === partId);

  const save = useMutation({
    mutationFn: (body: StockMoveInput) => api(`${STOCK_PATH}/moves`, { method: 'POST', body }),
    onSuccess: (_, { type: saved }) => {
      // First the form: while the lists load again, somebody may type the next one.
      reset(emptyForm(saved));
      return refresh();
    },
  });

  return (
    <section className="rounded-lg bg-surface p-6">
      <h2 className="mb-4 text-lg font-bold">{t('record')}</h2>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit((values) => save.mutate(values))}
      >
        <FilterTabs
          label={t('record')}
          value={type}
          onChange={(value) => {
            save.reset();
            reset({ ...getValues(), type: value });
          }}
          options={[
            { value: 'OUT', label: t('out') },
            { value: 'IN', label: t('in') },
          ]}
        />
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
        <SelectField
          label={t('part')}
          placeholder={tc('choose')}
          options={parts.map((row) => ({ value: row.id, label: localName(row) }))}
          error={fieldError('partId')}
          hint={part && t('inStoreNow', { quantity: part.quantity, unit: part.unit })}
          {...register('partId')}
        />
        <TextField
          inputMode="decimal"
          label={t('quantity')}
          error={fieldError('quantity')}
          {...register('quantity')}
        />
        {type === 'IN' ? (
          <>
            <TextField
              inputMode="decimal"
              label={t('priceForOne')}
              error={fieldError('unitPrice')}
              {...register('unitPrice')}
            />
            <SelectField
              label={t('supplier')}
              placeholder={tc('choose')}
              options={suppliers.map((row) => ({ value: row.id, label: row.name }))}
              error={fieldError('supplierId')}
              {...register('supplierId')}
            />
          </>
        ) : (
          <TextField
            label={t('takenBy')}
            hint={t('ticketHint')}
            error={fieldError('note')}
            {...register('note')}
          />
        )}
        <Button type="submit" isLoading={save.isPending}>
          {t(type === 'IN' ? 'saveIn' : 'saveOut')}
        </Button>
        <span role="status" className="text-[15px] text-ink-muted empty:hidden">
          {save.isSuccess && !formState.isDirty && tc('saved')}
        </span>
      </form>
    </section>
  );
}
