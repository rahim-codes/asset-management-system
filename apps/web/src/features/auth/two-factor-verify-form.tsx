import type { LoginResult } from '@ams/shared';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { FormHeader } from './form-header';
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
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState('');
  const verify = useMutation({
    mutationFn: () =>
      api<LoginResult>('/auth/two-factor/verify', {
        method: 'POST',
        body: { challengeToken, code },
      }),
    onSuccess: onDone,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    verify.mutate();
  };
  const switchMethod = () => {
    setUseRecovery(!useRecovery);
    setCode('');
    verify.reset();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <FormHeader
        title={t('verifyTitle')}
        hint={useRecovery ? t('recoveryHint') : t('verifyHint')}
      />
      {verify.isError && <Alert>{errorMessage(verify.error)}</Alert>}
      {useRecovery ? (
        <TextField
          label={t('recoveryCode')}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="ABCDE-FGH23"
          autoComplete="off"
          autoCapitalize="characters"
          required
        />
      ) : (
        <OtpField label={t('code')} value={code} onChange={setCode} />
      )}
      <Button type="submit" size="lg" isLoading={verify.isPending}>
        {t('verify')}
      </Button>
      <div className="flex flex-col items-center gap-3">
        <Button variant="link" size="inline" onClick={switchMethod}>
          {useRecovery ? t('useApp') : t('useRecovery')}
        </Button>
        <Button variant="link" size="inline" onClick={onBack}>
          {tAuth('backToSignIn')}
        </Button>
      </div>
    </form>
  );
}
