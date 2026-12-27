import {
  companySchema,
  newCompanySchema,
  PERMISSION_MODULES,
  type CompanyRow,
  type PermissionModule,
  type TemporaryPassword,
} from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Controller, useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';

export const COMPANIES_PATH = '/platform/companies';

interface FormValues {
  code: string;
  name: string;
  adminName: string;
  adminEmail: string;
  isActive: boolean;
  disabledModules: PermissionModule[];
}

interface Props {
  /** Null for a new company. */
  company: CompanyRow | null;
  onClose: () => void;
  onPassword: (temporaryPassword: string) => void;
}

export function CompanyForm({ company, onClose, onPassword }: Props) {
  const t = useTranslations('companies');
  const tModules = useTranslations('modules');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const { register, control, handleSubmit, formState, getValues } = useForm<FormValues>({
    // Each schema keeps only the fields that belong to it.
    resolver: zodResolver(company ? companySchema : newCompanySchema) as never,
    defaultValues: {
      code: '',
      adminName: '',
      adminEmail: '',
      name: company?.name ?? '',
      isActive: company?.isActive ?? true,
      disabledModules: company?.disabledModules ?? [],
    },
  });
  const fieldError = useFieldError(formState.errors, getValues);
  const save = useMutation({
    mutationFn: (body: FormValues) =>
      company
        ? api(`${COMPANIES_PATH}/${company.id}`, { method: 'PUT', body }).then(() => null)
        : api<TemporaryPassword>(COMPANIES_PATH, { method: 'POST', body }),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: [COMPANIES_PATH] });
      if (created) onPassword(created.temporaryPassword);
      else onClose();
    },
  });

  return (
    <Dialog title={t(company ? 'edit' : 'add')} onClose={onClose}>
      <form
        noValidate
        onSubmit={handleSubmit((values) => save.mutate(values))}
        className="flex flex-col gap-4"
      >
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
        <TextField label={t('name')} error={fieldError('name')} {...register('name')} />
        {!company && (
          <>
            <TextField
              label={t('code')}
              hint={t('codeHint')}
              error={fieldError('code')}
              {...register('code')}
            />
            <TextField
              label={t('adminName')}
              error={fieldError('adminName')}
              {...register('adminName')}
            />
            <TextField
              label={t('adminEmail')}
              type="email"
              error={fieldError('adminEmail')}
              {...register('adminEmail')}
            />
          </>
        )}
        <fieldset>
          <legend className="mb-3 text-[15px] font-semibold">{t('modules')}</legend>
          <Controller
            control={control}
            name="disabledModules"
            render={({ field: { value, onChange } }) => (
              <div className="grid gap-3 sm:grid-cols-2">
                {/* Users and roles stay on, or nobody could manage the company. */}
                {PERMISSION_MODULES.filter((key) => key !== 'users').map((key) => (
                  <Checkbox
                    key={key}
                    label={tModules(key)}
                    checked={!value.includes(key)}
                    onChange={({ target }) =>
                      onChange(
                        target.checked ? value.filter((item) => item !== key) : [...value, key],
                      )
                    }
                  />
                ))}
              </div>
            )}
          />
        </fieldset>
        {company && <Checkbox label={t('isActive')} {...register('isActive')} />}
        <FormActions isSaving={save.isPending} onCancel={onClose} />
      </form>
    </Dialog>
  );
}
