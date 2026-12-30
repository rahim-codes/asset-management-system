import { twoFactorVerifySchema, type LoginResult } from '@ams/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageTitle } from '@/components/ui/page-title';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { OtpField } from './otp-field';

interface Props {
  challengeToken: string;
  onDone: (result: LoginResult) => void;
  onBack: () => void;
}

export function TwoFactorVerifyForm({ challengeToken, onDone, onBack }: Props) {
  const t = useTranslations('twoFactor');
  const tAuth = useTranslations('auth');
  const errorMessage = useErrorMessage();
  const [usesRecovery, setUsesRecovery] = useState(false);
  const [code, setCode] = useState('');
  const body = { challengeToken, code };
  const verify = useMutation({
    mutationFn: () => api<LoginResult>('/auth/two-factor/verify', { method: 'POST', body }),
    onSuccess: onDone,
  });
  const switchMethod = () => {
    setUsesRecovery(!usesRecovery);
    setCode('');
    verify.reset();
  };

  return (
    <>
      <PageTitle
        title={t('verifyTitle')}
        hint={usesRecovery ? t('recoveryHint') : t('verifyHint')}
      />
      {verify.isError && <Alert>{errorMessage(verify.error)}</Alert>}
      {usesRecovery ? (
        <TextField
          label={t('recoveryCode')}
          value={code}
          onChangeText={setCode}
          placeholder="ABCDE-FGH23"
          autoCapitalize="characters"
          autoCorrect={false}
        />
      ) : (
        <OtpField label={t('code')} value={code} onChange={setCode} />
      )}
      <Button
        label={t('verify')}
        isLoading={verify.isPending}
        disabled={!twoFactorVerifySchema.safeParse(body).success}
        onPress={() => verify.mutate()}
      />
      <Button
        variant="link"
        label={usesRecovery ? t('useApp') : t('useRecovery')}
        onPress={switchMethod}
      />
      <Button variant="link" label={tAuth('backToSignIn')} onPress={onBack} />
    </>
  );
}
