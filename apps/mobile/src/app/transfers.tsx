import { Stack } from 'expo-router';
import { useTranslations } from 'use-intl';
import { TransfersScreen } from '@/features/transfers/transfers-screen';

export default function TransfersRoute() {
  const t = useTranslations('transfer');
  return (
    <>
      <Stack.Screen options={{ title: t('title') }} />
      <TransfersScreen />
    </>
  );
}
