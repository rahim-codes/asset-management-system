import { changePasswordSchema, type ChangePasswordInput } from '@ams/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageTitle } from '@/components/ui/page-title';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';

const EMPTY = { currentPassword: '', newPassword: '', repeat: '' };

/** isForced: after a temporary password, when nothing else is open yet. */
export function ChangePasswordForm({ isForced = false }: { isForced?: boolean }) {
  const t = useTranslations('password');
  const tAuth = useTranslations('auth');
  const tForm = useTranslations('form');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [values, setValues] = useState(EMPTY);
  const [isChecked, setIsChecked] = useState(false);
  const change = useMutation({
    mutationFn: (body: ChangePasswordInput) =>
      api('/auth/change-password', { method: 'POST', body }),
    onSuccess: () => {
      setValues(EMPTY);
      setIsChecked(false);
      return queryClient.invalidateQueries({ queryKey: ['session'] });
    },
  });

  const { repeat, ...body } = values;
  const input = changePasswordSchema.safeParse(body);
  const errors: Partial<typeof EMPTY> = isChecked
    ? {
        currentPassword: body.currentPassword ? undefined : tAuth('required'),
        newPassword: input.success || !body.currentPassword ? undefined : tForm('invalid'),
        repeat: repeat === body.newPassword ? undefined : t('different'),
      }
    : {};
  const submit = () => {
    setIsChecked(true);
    if (input.success && repeat === body.newPassword) change.mutate(input.data);
  };
  const field = (name: keyof typeof EMPTY) => ({
    value: values[name],
    onChangeText: (value: string) => setValues((old) => ({ ...old, [name]: value })),
    error: errors[name],
    secureTextEntry: true,
    autoCapitalize: 'none' as const,
  });

  return (
    <>
      <PageTitle title={t('title')} hint={t(isForced ? 'forcedHint' : 'hint')} />
      {change.isError && <Alert>{errorMessage(change.error)}</Alert>}
      {change.isSuccess && <Text accessibilityLiveRegion="polite">{t('changed')}</Text>}
      <TextField
        {...field('currentPassword')}
        label={t('current')}
        autoComplete="current-password"
      />
      <TextField
        {...field('newPassword')}
        label={t('new')}
        hint={t('rule')}
        autoComplete="new-password"
      />
      <TextField {...field('repeat')} label={t('repeat')} autoComplete="new-password" />
      <Button label={t('save')} isLoading={change.isPending} onPress={submit} />
    </>
  );
}
