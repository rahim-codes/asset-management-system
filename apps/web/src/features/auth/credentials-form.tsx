import { loginSchema, type LoginResult } from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button, buttonStyles } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { FormHeader } from './form-header';

export function CredentialsForm({ onDone }: { onDone: (result: LoginResult) => void }) {
  const t = useTranslations('auth');
  const errorMessage = useErrorMessage();
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { companyCode: '', identifier: '', password: '', rememberMe: true },
  });
  const login = useMutation({
    mutationFn: (body: object) => api<LoginResult>('/auth/login', { method: 'POST', body }),
    onSuccess: onDone,
  });
  const fieldError = (name: 'companyCode' | 'identifier' | 'password') =>
    formState.errors[name] && t('required');

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => login.mutate(values))}
      className="flex flex-col gap-5"
    >
      <FormHeader title={t('signIn')} hint={t('signInHint')} />
      {login.isError && <Alert>{errorMessage(login.error)}</Alert>}
      <TextField
        label={t('companyCode')}
        autoComplete="organization"
        autoCapitalize="characters"
        error={fieldError('companyCode')}
        {...register('companyCode')}
      />
      <TextField
        label={t('identifier')}
        autoComplete="username"
        autoCapitalize="none"
        error={fieldError('identifier')}
        {...register('identifier')}
      />
      <TextField
        label={t('password')}
        type="password"
        autoComplete="current-password"
        error={fieldError('password')}
        {...register('password')}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 py-2">
        <Checkbox label={t('rememberMe')} {...register('rememberMe')} />
        <Link href="/forgot-password" className={buttonStyles({ variant: 'link', size: 'inline' })}>
          {t('forgotPassword')}
        </Link>
      </div>
      <Button type="submit" size="lg" isLoading={login.isPending}>
        {t('signIn')}
      </Button>
    </form>
  );
}
