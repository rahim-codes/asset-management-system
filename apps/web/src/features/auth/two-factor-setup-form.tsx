import type { TwoFactorEnabled, TwoFactorSetup } from '@ams/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { QrCode } from '@/components/brand/qr-code';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { FormHeader } from './form-header';
import { OtpField } from './otp-field';

interface Props {
  challengeToken: string;
  onDone: (result: TwoFactorEnabled) => void;
  onBack: () => void;
}

export function TwoFactorSetupForm({ challengeToken, onDone, onBack }: Props) {
  const t = useTranslations('twoFactor');
  const tAuth = useTranslations('auth');
  const errorMessage = useErrorMessage();
  const [code, setCode] = useState('');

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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    enable.mutate();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <FormHeader title={t('setupTitle')} hint={t('setupHint')} />
      {error && <Alert>{errorMessage(error)}</Alert>}
      {setup.data && (
        <>
          <div className="self-center rounded-lg border border-line bg-white p-4">
            <QrCode value={setup.data.otpauthUrl} label={t('setupTitle')} className="size-44" />
          </div>
          <p className="text-sm text-ink-muted">
            {t('manualKey')}
            <span className="mt-1 block font-semibold break-all text-ink">
              {setup.data.secret.match(/.{1,4}/g)?.join(' ')}
            </span>
          </p>
          <OtpField label={t('code')} value={code} onChange={setCode} />
          <Button type="submit" size="lg" isLoading={enable.isPending}>
            {t('enable')}
          </Button>
        </>
      )}
      <Button variant="link" size="inline" onClick={onBack}>
        {tAuth('backToSignIn')}
      </Button>
    </form>
  );
}
