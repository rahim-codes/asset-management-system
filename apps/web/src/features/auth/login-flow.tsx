'use client';

import type { LoginResult, TwoFactorEnabled } from '@ams/shared';
import { useState } from 'react';
import { CredentialsForm } from './credentials-form';
import { RecoveryCodes } from './recovery-codes';
import { TwoFactorSetupForm } from './two-factor-setup-form';
import { TwoFactorVerifyForm } from './two-factor-verify-form';
import { useEnterApp } from './use-session';

type Step =
  | { name: 'credentials' }
  | { name: 'verify' | 'setup'; challengeToken: string }
  | { name: 'recovery-codes'; result: TwoFactorEnabled };

export function LoginFlow() {
  const [step, setStep] = useState<Step>({ name: 'credentials' });
  const enterApp = useEnterApp();
  const restart = () => setStep({ name: 'credentials' });

  const handleResult = (result: LoginResult) => {
    if (result.status === 'AUTHENTICATED') return enterApp(result.user);
    const name = result.status === 'TWO_FACTOR_REQUIRED' ? 'verify' : 'setup';
    setStep({ name, challengeToken: result.challengeToken });
  };

  switch (step.name) {
    case 'credentials':
      return <CredentialsForm onDone={handleResult} />;
    case 'verify':
      return (
        <TwoFactorVerifyForm
          challengeToken={step.challengeToken}
          onDone={handleResult}
          onBack={restart}
        />
      );
    case 'setup':
      return (
        <TwoFactorSetupForm
          challengeToken={step.challengeToken}
          onDone={(result) => setStep({ name: 'recovery-codes', result })}
          onBack={restart}
        />
      );
    case 'recovery-codes':
      return (
        <RecoveryCodes
          codes={step.result.recoveryCodes}
          onDone={() => enterApp(step.result.user)}
        />
      );
  }
}
