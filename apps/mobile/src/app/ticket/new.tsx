import { useLocalSearchParams } from 'expo-router';
import { NewTicketScreen } from '@/features/tickets/new-ticket-screen';

export default function NewTicketRoute() {
  const { asset } = useLocalSearchParams<{ asset?: string }>();
  return <NewTicketScreen assetCode={asset ?? ''} />;
}
