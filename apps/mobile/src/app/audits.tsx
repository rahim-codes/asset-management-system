import { Stack } from 'expo-router';
import { useTranslations } from 'use-intl';
import { AuditsScreen } from '@/features/audits/audits-screen';

export default function AuditsRoute() {
  const t = useTranslations('physicalAudit');
  return (
    <>
      <Stack.Screen options={{ title: t('title') }} />
      <AuditsScreen />
    </>
  );
}
