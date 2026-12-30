import { Stack } from 'expo-router';
import { useTranslations } from 'use-intl';
import { AlertsScreen } from '@/features/alerts/alerts-screen';

export default function AlertsRoute() {
  const t = useTranslations('mobile');
  return (
    <>
      <Stack.Screen options={{ title: t('alerts') }} />
      <AlertsScreen />
    </>
  );
}
