import { Suspense } from 'react';
import { GatePassScreen } from '@/features/gate-pass/gate-pass-screen';

export default function Page() {
  return (
    <Suspense>
      <GatePassScreen />
    </Suspense>
  );
}
