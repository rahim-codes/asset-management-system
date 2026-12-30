import { loginSchema, type LoginInput, type LoginResult } from '@ams/shared';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type ComponentRef } from 'react';
import type { TextInput } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageTitle } from '@/components/ui/page-title';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';

const EMPTY = { companyCode: '', identifier: '', password: '' };

export function CredentialsForm({ onDone }: { onDone: (result: LoginResult) => void }) {
  const t = useTranslations('auth');
  const errorMessage = useErrorMessage();
  const [values, setValues] = useState(EMPTY);
  const [isChecked, setIsChecked] = useState(false);
  const [showsHelp, setShowsHelp] = useState(false);
  const identifier = useRef<ComponentRef<typeof TextInput>>(null);
  const password = useRef<ComponentRef<typeof TextInput>>(null);
  const login = useMutation({
    mutationFn: (body: LoginInput) => api<LoginResult>('/auth/login', { method: 'POST', body }),
    onSuccess: onDone,
  });

  const submit = () => {
    setIsChecked(true);
    // A phone belongs to one person, so it stays signed in.
    const input = loginSchema.safeParse({ ...values, rememberMe: true });
    if (input.success && !login.isPending) login.mutate(input.data);
  };
  const field = (name: keyof typeof EMPTY) => ({
    label: t(name),
    value: values[name],
    onChangeText: (value: string) => setValues((old) => ({ ...old, [name]: value })),
    error: isChecked && !values[name].trim() ? t('required') : undefined,
    autoCorrect: false,
  });

  return (
    <>
      <PageTitle title={t('signIn')} hint={t('signInHint')} />
      {login.isError && <Alert>{errorMessage(login.error)}</Alert>}
      <TextField
        {...field('companyCode')}
        autoCapitalize="characters"
        autoComplete="organization"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => identifier.current?.focus()}
      />
      <TextField
        {...field('identifier')}
        ref={identifier}
        autoCapitalize="none"
        autoComplete="username"
        keyboardType="email-address"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => password.current?.focus()}
      />
      <TextField
        {...field('password')}
        ref={password}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button label={t('signIn')} isLoading={login.isPending} onPress={submit} />
      <Button label={t('forgotPassword')} variant="link" onPress={() => setShowsHelp(!showsHelp)} />
      {showsHelp && <Text color="inkMuted">{t('forgotHint')}</Text>}
    </>
  );
}
