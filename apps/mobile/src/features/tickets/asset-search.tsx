import { assetCodeOf } from '@ams/shared';
import { useDeferredValue, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { QueryState } from '@/components/ui/query-state';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { isNoConnection } from '@/lib/connection';
import { useNearbyAssets } from './ticket-api';

/** For who has no sticker in front of them. */
export function AssetSearch({ onPick }: { onPick: (code: string) => void }) {
  const t = useTranslations();
  const [text, setText] = useState('');
  const search = useDeferredValue(text.trim());
  const assets = useNearbyAssets(search);
  const code = assetCodeOf(search);
  return (
    <>
      <Button variant="outline" label={t('mobile.scan')} onPress={() => router.navigate('/scan')} />
      <TextField
        label={t('mobile.searchAsset')}
        placeholder={t('tickets.assetPlaceholder')}
        hint={t('tickets.assetHint')}
        value={text}
        onChangeText={setText}
        autoCorrect={false}
      />
      {assets.data?.map(({ id, assetCode, name }) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          onPress={() => onPick(assetCode)}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Card style={styles.card}>
            <Text weight="semibold">{name}</Text>
            <Text size="sm" color="inkMuted">
              {assetCode}
            </Text>
          </Card>
        </Pressable>
      ))}
      {assets.data?.length === 0 && <Text color="inkMuted">{t('common.nothingFound')}</Text>}
      {!assets.data && <QueryState query={assets} />}
      {!assets.data && isNoConnection(assets.error) && code && (
        <Button label={t('mobile.useCode', { code })} onPress={() => onPick(code)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({ card: { gap: 0 }, pressed: { opacity: 0.7 } });
