import { physicalAuditSchema, type MasterOption } from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useForm, type Resolver } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useLocalName, useMasterOptions } from '@/features/setup/use-master';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';
import { auditPage, AUDITS_PATH, useAuditStep } from './audit-api';

type FormValues = Record<
  'title' | 'branchId' | 'departmentId' | 'locationId' | 'categoryId',
  string
>;

/** FR-33: begins an audit of everything, or of one place or kind. */
export function AuditDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const branches = useMasterOptions('branches').data;
  const departments = useMasterOptions('departments').data;
  const locations = useMasterOptions('locations').data;
  const categories = useMasterOptions('categories').data;
  const { register, handleSubmit, formState, getValues } = useForm<FormValues>({
    resolver: zodResolver(physicalAuditSchema) as unknown as Resolver<FormValues>,
    defaultValues: { title: '', branchId: '', departmentId: '', locationId: '', categoryId: '' },
  });
  const fieldError = useFieldError(formState.errors, getValues);
  const begin = useAuditStep<FormValues, { auditNo: string }>(AUDITS_PATH, ({ auditNo }) =>
    router.push(auditPage(auditNo)),
  );
  const toOptions = (list: MasterOption[] = []) =>
    list.map((item) => ({ value: item.id, label: localName(item) }));
  const isEmpty = begin.error && 'code' in begin.error && begin.error.code === 'VALIDATION_FAILED';
  return (
    <Dialog title={t('physicalAudit.new')} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit((values) => begin.mutate(values))}
      >
        {begin.isError && (
          <Alert>{isEmpty ? t('physicalAudit.noAssets') : errorMessage(begin.error)}</Alert>
        )}
        <TextField
          label={t('physicalAudit.name')}
          placeholder={t('physicalAudit.nameExample')}
          maxLength={150}
          error={fieldError('title')}
          {...register('title')}
        />
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <SelectField
            label={t('common.department')}
            placeholder={t('common.all')}
            options={toOptions(departments)}
            {...register('departmentId')}
          />
          <SelectField
            label={t('assets.location')}
            placeholder={t('common.all')}
            options={toOptions(locations)}
            {...register('locationId')}
          />
          <SelectField
            label={t('assets.branch')}
            placeholder={t('common.all')}
            options={toOptions(branches)}
            {...register('branchId')}
          />
          <SelectField
            label={t('assets.category')}
            placeholder={t('common.all')}
            options={toOptions(categories)}
            {...register('categoryId')}
          />
        </div>
        <p className="text-sm text-ink-muted">{t('physicalAudit.howItWorks')}</p>
        <FormActions
          isSaving={begin.isPending}
          onCancel={onClose}
          saveLabel={t('physicalAudit.begin')}
        />
      </form>
    </Dialog>
  );
}
