import { Suspense } from 'react';
import { TicketScreen } from '@/features/tickets/ticket-screen';

export default async function Page({ params }: PageProps<'/tickets/[ticketNo]'>) {
  const { ticketNo } = await params;
  return (
    <Suspense>
      <TicketScreen ticketNo={decodeURIComponent(ticketNo)} />
    </Suspense>
  );
}
