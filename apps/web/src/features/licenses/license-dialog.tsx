import { licenseSchema, type LicenseDetail, type MasterOption } from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useForm, type Resolver } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useMasterOptions } from '@/features/setup/use-master';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';
import { licensePage, LICENSES_PATH, useLicenseStep } from './license-api';

interface FormValues {
  name: string;
  supplierId: string;
  seats: string;
  purchasedOn: string;
  expiresOn: string;
  cost: string;
  licenseKey: string;
  note: string;
  isActive: boolean;
}

interface LicenseDialogProps {
  /** Null for a new one. */
  license: LicenseDetail | null;
  onClose: () => void;
}

/** FR-37 */
export function LicenseDialog(props: LicenseDialogProps) {
  const t = useTranslations('licenses');
  const tc = useTranslations('common');
  const suppliers = useMasterOptions('suppliers').data;
  return (
    <Dialog title={t(props.license ? 'edit' : 'new')} onClose={props.onClose}>
      {/* A select box can only show a saved value it has an option for, so the form waits. */}
      {suppliers ? (
        <LicenseForm {...props} suppliers={suppliers} />
      ) : (
        <p role="status">{tc('loading')}</p>
      )}
    </Dialog>
  );
}

function LicenseForm({
  license,
  suppliers,
  onClose,
}: LicenseDialogProps & { suppliers: MasterOption[] }) {
  const t = useTranslations('licenses');
  const tc = useTranslations('common');
  const ta = useTranslations('assets');
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const { register, handleSubmit, formState, getValues } = useForm<FormValues>({
    resolver: zodResolver(licenseSchema) as unknown as Resolver<FormValues>,
    defaultValues: {
      name: license?.name ?? '',
      supplierId: license?.supplier?.id ?? '',
      seats: String(license?.seats ?? 1),
      purchasedOn: license?.purchasedOn ?? '',
      expiresOn: license?.expiresOn ?? '',
      cost: license?.cost ?? '',
      licenseKey: '',
      note: license?.note ?? '',
      isActive: license?.isActive ?? true,
    },
  });
  const fieldError = useFieldError(formState.errors, getValues);
  const save = useLicenseStep<{ id: string } | undefined>(
    license ? `${LICENSES_PATH}/${license.id}` : LICENSES_PATH,
    {
      method: license ? 'PUT' : 'POST',
      onDone: (saved) => (saved?.id ? router.push(licensePage(saved.id)) : onClose()),
    },
  );
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit(({ licenseKey, ...values }) =>
        // The saved key is never sent here, so an empty box means "leave it".
        save.mutate({ ...values, ...(licenseKey && { licenseKey }) }),
      )}
    >
      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      <TextField
        label={t('name')}
        placeholder={t('nameExample')}
        maxLength={150}
        error={fieldError('name')}
        {...register('name')}
      />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <TextField
          type="number"
          min={Math.max(1, license?.used ?? 1)}
          label={t('seats')}
          hint={license && license.used > 0 ? t('seatsUsed', { count: license.used }) : undefined}
          error={fieldError('seats')}
          {...register('seats')}
        />
        <TextField
          inputMode="decimal"
          label={t('cost')}
          error={fieldError('cost')}
          {...register('cost')}
        />
        <TextField
          type="date"
          label={t('purchasedOn')}
          error={fieldError('purchasedOn')}
          {...register('purchasedOn')}
        />
        <TextField
          type="date"
          label={t('expiresOn')}
          hint={t('expiresOnHint')}
          error={fieldError('expiresOn')}
          {...register('expiresOn')}
        />
      </div>
      <SelectField
        label={ta('supplier')}
        placeholder={tc('none')}
        options={suppliers.map(({ id, name }) => ({ value: id, label: name }))}
        {...register('supplierId')}
      />
      <TextField
        autoComplete="off"
        maxLength={500}
        label={t('key')}
        hint={t(license?.hasKey ? 'keySaved' : 'keyHint')}
        {...register('licenseKey')}
      />
      <TextField label={t('note')} maxLength={500} {...register('note')} />
      {license && <Checkbox label={t('isActive')} {...register('isActive')} />}
      <FormActions isSaving={save.isPending} onCancel={onClose} />
    </form>
  );
}
