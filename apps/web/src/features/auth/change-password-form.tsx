'use client';

import { changePasswordSchema } from '@ams/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { FormHeader } from './form-header';

/** isForced: after a temporary password, when nothing else is open yet. */
export function ChangePasswordForm({ isForced = false }: { isForced?: boolean }) {
  const t = useTranslations('password');
  const tForm = useTranslations('form');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<{ newPassword?: string; repeat?: string }>({});
  const change = useMutation({
    mutationFn: (body: object) => api('/auth/change-password', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['session'] }),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const { repeat, ...body } = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const isValid = changePasswordSchema.safeParse(body).success;
    const isSame = body.newPassword === repeat;
    setErrors({
      newPassword: isValid ? undefined : tForm('invalid'),
      repeat: isSame ? undefined : t('different'),
    });
    if (isValid && isSame) change.mutate(body, { onSuccess: () => form.reset() });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <FormHeader title={t('title')} hint={t(isForced ? 'forcedHint' : 'hint')} />
      {change.isError && <Alert>{errorMessage(change.error)}</Alert>}
      {change.isSuccess && <p role="status">{t('changed')}</p>}
      <TextField
        label={t('current')}
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
      />
      <TextField
        label={t('new')}
        hint={t('rule')}
        error={errors.newPassword}
        name="newPassword"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
      />
      <TextField
        label={t('repeat')}
        error={errors.repeat}
        name="repeat"
        type="password"
        autoComplete="new-password"
        required
      />
      <Button type="submit" size="lg" isLoading={change.isPending}>
        {t('save')}
      </Button>
    </form>
  );
}
