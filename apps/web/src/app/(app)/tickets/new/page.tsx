import { Suspense } from 'react';
import { NewTicketScreen } from '@/features/tickets/new-ticket-screen';

export default function Page() {
  return (
    <Suspense>
      <NewTicketScreen />
    </Suspense>
  );
}
