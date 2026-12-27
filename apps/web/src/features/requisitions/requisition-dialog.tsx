import { REQUISITION_KINDS, requisitionSchema, type RequisitionKind } from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useFieldArray, useForm, useWatch, type Resolver } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useControlStep } from '@/features/asset-control/control-api';
import { useSession } from '@/features/auth/use-session';
import { useLocalName, useMasterOptions } from '@/features/setup/use-master';
import { today } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';
import { requisitionPage, REQUISITIONS_PATH } from './requisition-api';

interface FormValues {
  kind: RequisitionKind;
  departmentId: string;
  employeeId: string;
  reason: string;
  returnBy: string;
  items: { categoryId: string; quantity: string }[];
}

const MAX_LINES = 20;

/** FR-35 and FR-36. People who only see their own things ask for themselves. */
export function RequisitionDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('requisition');
  const tc = useTranslations('common');
  const tf = useTranslations('form');
  const ta = useTranslations('assets');
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const isForSelf = useSession().data?.role.dataScope === 'OWN';
  const categories = useMasterOptions('categories').data ?? [];
  const departments = useMasterOptions('departments', !isForSelf).data ?? [];
  const employees = useMasterOptions('employees', !isForSelf).data ?? [];
  const { register, handleSubmit, formState, getValues, setValue, setError, control } =
    useForm<FormValues>({
      resolver: zodResolver(requisitionSchema) as unknown as Resolver<FormValues>,
      defaultValues: {
        kind: 'PERMANENT',
        departmentId: '',
        employeeId: '',
        reason: '',
        returnBy: '',
        items: [{ categoryId: '', quantity: '1' }],
      },
    });
  const lines = useFieldArray({ control, name: 'items' });
  const [kind, departmentId, items] = useWatch({
    control,
    name: ['kind', 'departmentId', 'items'],
  });
  const fieldError = useFieldError(formState.errors, getValues);
  const send = useControlStep<{ requisitionNo: string }>(REQUISITIONS_PATH, {
    onDone: ({ requisitionNo }) => router.push(requisitionPage(requisitionNo)),
  });
  return (
    <Dialog title={t('new')} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit((values) => {
          if (!isForSelf && !values.departmentId) {
            setError('departmentId', { message: 'required' });
            return;
          }
          send.mutate(values);
        })}
      >
        {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
        <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
          <legend className="mb-1.5 text-[15px] font-semibold">{t('howLong')}</legend>
          {REQUISITION_KINDS.map((value) => (
            <label key={value} className="inline-flex items-center gap-2.5 text-[15px]">
              <input
                type="radio"
                value={value}
                className="size-5 accent-brand"
                {...register('kind')}
              />
              {t(`kinds.${value}`)}
            </label>
          ))}
        </fieldset>
        {kind === 'LOAN' && (
          <TextField
            type="date"
            min={today()}
            label={t('returnBy')}
            error={fieldError('returnBy')}
            {...register('returnBy')}
          />
        )}
        <div className="flex flex-col gap-3">
          {lines.fields.map((line, index) => {
            const problems = formState.errors.items?.[index];
            return (
              <div key={line.id} className="flex items-start gap-2.5">
                <div className="min-w-0 grow">
                  <SelectField
                    label={ta('category')}
                    placeholder={tc('choose')}
                    options={categories
                      .filter(
                        ({ id }) =>
                          !items.some((item, other) => other !== index && item.categoryId === id),
                      )
                      .map((item) => ({ value: item.id, label: localName(item) }))}
                    error={problems?.categoryId && tf('required')}
                    {...register(`items.${index}.categoryId`)}
                  />
                </div>
                <div className="w-24 shrink-0">
                  <TextField
                    type="number"
                    min={1}
                    max={50}
                    label={t('quantity')}
                    error={problems?.quantity && tf('invalid')}
                    {...register(`items.${index}.quantity`)}
                  />
                </div>
                {lines.fields.length > 1 && (
                  <button
                    type="button"
                    aria-label={t('removeLine', { number: index + 1 })}
                    onClick={() => lines.remove(index)}
                    className="mt-7 rounded-md p-3 text-danger-ink hover:bg-danger-soft"
                  >
                    <Trash2 className="size-5" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
          {lines.fields.length < Math.min(MAX_LINES, categories.length) && (
            <Button
              variant="link"
              size="inline"
              className="self-start"
              onClick={() => lines.append({ categoryId: '', quantity: '1' })}
            >
              {t('addLine')}
            </Button>
          )}
        </div>
        {!isForSelf && (
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <SelectField
              label={tc('department')}
              placeholder={tc('choose')}
              options={departments.map(({ id, name }) => ({ value: id, label: name }))}
              error={fieldError('departmentId')}
              {...register('departmentId', { onChange: () => setValue('employeeId', '') })}
            />
            <SelectField
              label={t('forWhom')}
              placeholder={t('wholeDepartment')}
              options={employees
                .filter((employee) => employee.departmentId === departmentId)
                .map(({ id, name, employeeNo }) => ({
                  value: id,
                  label: `${name} (${employeeNo})`,
                }))}
              error={fieldError('employeeId')}
              {...register('employeeId')}
            />
          </div>
        )}
        <TextField
          label={t('reason')}
          placeholder={t('reasonExample')}
          maxLength={300}
          error={fieldError('reason')}
          {...register('reason')}
        />
        <p className="text-sm text-ink-muted">{t('howItWorks')}</p>
        <FormActions isSaving={send.isPending} onCancel={onClose} saveLabel={t('askForIt')} />
      </form>
    </Dialog>
  );
}
