import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslations } from 'use-intl';
import { TicketScreen } from '@/features/tickets/ticket-screen';

export default function TicketRoute() {
  const t = useTranslations('tickets');
  const { ticketNo, photo } = useLocalSearchParams<{ ticketNo: string; photo?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: t('ticket') }} />
      <TicketScreen ticketNo={ticketNo} photoFailed={photo === 'failed'} />
    </>
  );
}
