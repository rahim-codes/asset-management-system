import { Suspense } from 'react';
import { ClearanceScreen } from '@/features/asset-control/clearance-screen';

export default function Page() {
  return (
    <Suspense>
      <ClearanceScreen />
    </Suspense>
  );
}
