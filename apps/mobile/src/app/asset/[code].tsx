import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslations } from 'use-intl';
import { AssetScreen } from '@/features/assets/asset-screen';

export default function AssetRoute() {
  const t = useTranslations('assets');
  const { code } = useLocalSearchParams<{ code: string }>();
  return (
    <>
      <Stack.Screen options={{ title: t('asset') }} />
      <AssetScreen code={code} />
    </>
  );
}
