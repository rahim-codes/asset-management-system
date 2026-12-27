import { userSchema, type TemporaryPassword, type UserRow } from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useIsSuperAdmin, useSession } from '@/features/auth/use-session';
import { useMasterOptions } from '@/features/setup/use-master';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';
import { DepartmentCheckboxes } from './department-checkboxes';
import { ExceptionEditor } from './exception-editor';
import { useRoles } from './use-roles';

type FormValues = z.input<typeof userSchema>;

interface Props {
  /** Null for a new user. */
  user: UserRow | null;
  onClose: () => void;
  onPassword: (temporaryPassword: string) => void;
}

export function UserForm({ user, onClose, onPassword }: Props) {
  const t = useTranslations();
  const { data: roles } = useRoles();
  const { data: employees } = useMasterOptions('employees');
  return (
    <Dialog title={t(user ? 'users.editUser' : 'users.addUser')} onClose={onClose}>
      {/* The form starts only when its select boxes have their choices. */}
      {roles && employees ? (
        <UserFields
          user={user}
          roleOptions={roles.map((role) => ({ value: role.id, label: role.name }))}
          employeeOptions={employees.map((employee) => ({
            value: employee.id,
            label: `${employee.name} (${employee.employeeNo})`,
          }))}
          onClose={onClose}
          onPassword={onPassword}
        />
      ) : (
        <p role="status">{t('common.loading')}</p>
      )}
    </Dialog>
  );
}

interface FieldsProps extends Props {
  roleOptions: { value: string; label: string }[];
  employeeOptions: { value: string; label: string }[];
}

function UserFields({ user, roleOptions, employeeOptions, onClose, onPassword }: FieldsProps) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const isSuperAdmin = useIsSuperAdmin();
  const isSelf = useSession().data?.id === user?.id;
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all(
      ['/users', '/roles'].map((path) => queryClient.invalidateQueries({ queryKey: [path] })),
    );

  const { register, control, handleSubmit, formState, getValues } = useForm<FormValues>({
    resolver: zodResolver(userSchema) as never,
    defaultValues: {
      name: user?.name ?? '',
      email: user?.email ?? '',
      phone: user?.phone ?? '',
      roleId: user?.role.id ?? '',
      employeeId: user?.employeeId ?? '',
      departmentIds: user?.departmentIds ?? [],
      overrides: user?.overrides ?? [],
      isActive: user?.isActive ?? true,
    },
  });
  const fieldError = useFieldError(formState.errors, getValues);

  const save = useMutation({
    mutationFn: (body: FormValues) =>
      user
        ? api(`/users/${user.id}`, { method: 'PUT', body }).then(() => null)
        : api<TemporaryPassword>('/users', { method: 'POST', body }),
    onSuccess: async (created) => {
      await refresh();
      if (created) onPassword(created.temporaryPassword);
      else onClose();
    },
  });

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => save.mutate(values))}
      className="flex flex-col gap-4"
    >
      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      <TextField label={t('users.name')} error={fieldError('name')} {...register('name')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('users.email')}
          type="email"
          hint={t('users.loginHint')}
          error={
            fieldError('email') && (getValues('email') ? fieldError('email') : t('users.loginHint'))
          }
          {...register('email')}
        />
        <TextField
          label={t('users.phone')}
          type="tel"
          error={fieldError('phone')}
          {...register('phone')}
        />
      </div>
      <SelectField
        label={t('users.role')}
        options={roleOptions}
        placeholder={t('common.choose')}
        error={fieldError('roleId')}
        {...register('roleId')}
      />
      <SelectField
        label={t('users.employee')}
        options={employeeOptions}
        placeholder={t('common.none')}
        hint={t('users.employeeHint')}
        {...register('employeeId')}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[15px] font-semibold">{t('users.userDepartments')}</legend>
        <Controller
          control={control}
          name="departmentIds"
          render={({ field }) => (
            <DepartmentCheckboxes value={field.value ?? []} onChange={field.onChange} />
          )}
        />
      </fieldset>
      {isSuperAdmin && (
        <Controller
          control={control}
          name="overrides"
          render={({ field }) => (
            <ExceptionEditor value={field.value ?? []} onChange={field.onChange} />
          )}
        />
      )}
      {!isSelf && <Checkbox label={t('users.isActive')} {...register('isActive')} />}
      {user && !isSelf && <LoginHelp user={user} onPassword={onPassword} onChanged={refresh} />}
      <FormActions isSaving={save.isPending} onCancel={onClose} />
    </form>
  );
}

interface LoginHelpProps {
  user: UserRow;
  onPassword: (temporaryPassword: string) => void;
  onChanged: () => void;
}

function LoginHelp({ user, onPassword, onChanged }: LoginHelpProps) {
  const t = useTranslations('users');
  const errorMessage = useErrorMessage();
  const resetPassword = useMutation({
    mutationFn: () =>
      api<TemporaryPassword>(`/users/${user.id}/reset-password`, { method: 'POST' }),
    onSuccess: ({ temporaryPassword }) => onPassword(temporaryPassword),
  });
  const resetTwoFactor = useMutation({
    mutationFn: () => api(`/users/${user.id}/reset-two-factor`, { method: 'POST' }),
    onSuccess: onChanged,
  });
  const error = resetPassword.error ?? resetTwoFactor.error;
  const ask = (question: string, action: () => void) => {
    if (window.confirm(question)) action();
  };
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      {error && <Alert>{errorMessage(error)}</Alert>}
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="outline"
          isLoading={resetPassword.isPending}
          onClick={() =>
            ask(t('resetPasswordConfirm', { name: user.name }), () => resetPassword.mutate())
          }
        >
          {t('resetPassword')}
        </Button>
        {user.hasTwoFactor && !resetTwoFactor.isSuccess && (
          <Button
            variant="outline"
            isLoading={resetTwoFactor.isPending}
            onClick={() =>
              ask(t('resetTwoFactorConfirm', { name: user.name }), () => resetTwoFactor.mutate())
            }
          >
            {t('resetTwoFactor')}
          </Button>
        )}
      </div>
      {resetTwoFactor.isSuccess && <p role="status">{t('twoFactorReset')}</p>}
    </div>
  );
}
