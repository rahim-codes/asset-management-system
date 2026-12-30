import type { TwoFactorEnabled, TwoFactorSetup } from '@ams/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { PageTitle } from '@/components/ui/page-title';
import { Text } from '@/components/ui/text';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { OtpField } from './otp-field';

interface Props {
  challengeToken: string;
  onDone: (result: TwoFactorEnabled) => void;
  onBack: () => void;
}

/** A phone can not scan its own screen, so it opens the authenticator app or copies the key. */
export function TwoFactorSetupForm({ challengeToken, onDone, onBack }: Props) {
  const t = useTranslations('twoFactor');
  const tAuth = useTranslations('auth');
  const tMobile = useTranslations('mobile');
  const errorMessage = useErrorMessage();
  const [code, setCode] = useState('');
  const [hasNoApp, setHasNoApp] = useState(false);

  // Each call makes a new key, so it must run once and never again in the background.
  const setup = useQuery({
    queryKey: ['two-factor-setup', challengeToken],
    queryFn: () =>
      api<TwoFactorSetup>('/auth/two-factor/setup', { method: 'POST', body: { challengeToken } }),
    staleTime: Infinity,
    gcTime: 0,
  });
  const enable = useMutation({
    mutationFn: () =>
      api<TwoFactorEnabled>('/auth/two-factor/enable', {
        method: 'POST',
        body: { challengeToken, code },
      }),
    onSuccess: onDone,
  });
  const error = setup.error ?? enable.error;

  return (
    <>
      <PageTitle title={t('setupTitle')} hint={tMobile('twoFactorHint')} />
      {error && <Alert>{errorMessage(error)}</Alert>}
      {setup.isPending && <ActivityIndicator />}
      {setup.data && (
        <>
          <Card>
            <Button
              label={tMobile('openAuthenticator')}
              onPress={() => {
                Linking.openURL(setup.data.otpauthUrl).catch(() => setHasNoApp(true));
              }}
            />
            {hasNoApp && <Text color="dangerInk">{tMobile('noAuthenticator')}</Text>}
            <Text color="inkMuted">{tMobile('manualKey')}</Text>
            <Text weight="semibold" selectable>
              {setup.data.secret.match(/.{1,4}/g)?.join(' ')}
            </Text>
            <CopyButton value={setup.data.secret} />
          </Card>
          <OtpField label={t('code')} value={code} onChange={setCode} />
          <Button
            label={t('enable')}
            isLoading={enable.isPending}
            disabled={code.length !== 6}
            onPress={() => enable.mutate()}
          />
        </>
      )}
      <Button variant="link" label={tAuth('backToSignIn')} onPress={onBack} />
    </>
  );
}
