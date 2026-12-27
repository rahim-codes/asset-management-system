import { masterSchemas, type MasterResource, type MasterRow } from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useForm, type UseFormRegisterReturn } from 'react-hook-form';
import type { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';
import { SETUP_SCREENS, type MasterField } from './setup-config';
import { useLocalName, useMasterOptions } from './use-master';

type FormValues = Record<string, string | number | boolean>;

interface Props {
  resource: MasterResource;
  /** Null for a new record. */
  row: MasterRow | null;
  onClose: () => void;
  /** Where to save, for screens outside Setup with their own permission. */
  path?: string;
  title?: string;
  /** Fields that make no sense on that screen. */
  without?: string[];
  onSaved?: () => Promise<unknown>;
}

export function MasterForm({
  resource,
  row,
  onClose,
  path = `/master/${resource}`,
  title,
  without = [],
  onSaved,
}: Props) {
  const t = useTranslations('setup');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const { fields, defaults } = SETUP_SCREENS[resource];
  const { register, handleSubmit, formState, getValues } = useForm<FormValues>({
    // The fields come from a config, so the form can not know the exact schema type.
    resolver: zodResolver(masterSchemas[resource] as unknown as z.ZodType<FormValues, FormValues>),
    defaultValues: {
      isActive: true,
      ...Object.fromEntries(
        Object.entries(defaults).map(([key, value]) => [
          key,
          (row?.[key] ?? value) as FormValues[string],
        ]),
      ),
      ...(row && { isActive: row.isActive }),
    },
  });
  const fieldError = useFieldError(formState.errors, getValues);
  const save = useMutation({
    mutationFn: (body: FormValues) =>
      row ? api(`${path}/${row.id}`, { method: 'PUT', body }) : api(path, { method: 'POST', body }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [`/master/${resource}`] });
      await onSaved?.();
      onClose();
    },
  });

  return (
    <Dialog
      title={title ?? `${t(row ? 'editTitle' : 'add')}: ${t(`sections.${resource}`)}`}
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={handleSubmit((values) => save.mutate(values))}
        className="flex flex-col gap-4"
      >
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
        {fields
          .filter(({ name }) => !without.includes(name))
          .map((field) => (
            <MasterInput
              key={field.name}
              field={field}
              error={fieldError(field.name)}
              currentId={row?.[field.name]}
              registration={register(field.name)}
            />
          ))}
        <Checkbox label={t('fields.isActive')} {...register('isActive')} />
        <FormActions isSaving={save.isPending} onCancel={onClose} />
      </form>
    </Dialog>
  );
}

interface InputProps {
  field: MasterField;
  error: string | undefined;
  currentId: unknown;
  registration: UseFormRegisterReturn;
}

function MasterInput({ field, error, currentId, registration }: InputProps) {
  const t = useTranslations('setup');
  const label = t(`fields.${field.label}`);
  const hint = field.hint && t(`hints.${field.hint}`);

  if (field.type === 'checkbox') return <Checkbox label={label} {...registration} />;
  if (field.type === 'select' && field.from) {
    return (
      <MasterSelect
        from={field.from}
        // A select fills in late. Until then the browser would drop the saved choice.
        currentId={typeof currentId === 'string' ? currentId : ''}
        label={label}
        hint={hint}
        error={error}
        registration={registration}
      />
    );
  }
  return (
    <TextField
      label={label}
      hint={hint}
      error={error}
      inputMode={field.type === 'number' ? 'decimal' : undefined}
      {...registration}
    />
  );
}

interface SelectProps {
  from: MasterResource;
  currentId: string;
  label: string;
  hint: string | undefined;
  error: string | undefined;
  registration: UseFormRegisterReturn;
}

function MasterSelect({ from, currentId, registration, ...props }: SelectProps) {
  const t = useTranslations('common');
  const localName = useLocalName();
  const { data } = useMasterOptions(from);
  const options = (data ?? []).map((option) => ({ value: option.id, label: localName(option) }));
  if (!data) return <SelectField {...props} options={[]} placeholder={t('loading')} disabled />;
  // The saved record may be switched off by now. Keep it selected instead of losing it.
  if (currentId && !options.some(({ value }) => value === currentId)) {
    options.push({ value: currentId, label: t('inactive') });
  }
  return <SelectField {...props} options={options} placeholder={t('choose')} {...registration} />;
}
