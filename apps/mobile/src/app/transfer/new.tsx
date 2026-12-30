import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslations } from 'use-intl';
import { NewTransferScreen } from '@/features/transfers/new-transfer-screen';

export default function NewTransferRoute() {
  const t = useTranslations('transfer');
  const { asset } = useLocalSearchParams<{ asset: string }>();
  return (
    <>
      <Stack.Screen options={{ title: t('new') }} />
      <NewTransferScreen asset={asset} />
    </>
  );
}
