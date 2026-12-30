import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { pickPhoto } from '@/lib/photo';
import { Alert } from './alert';
import { Button } from './button';

interface PhotoButtonsProps {
  isLoading?: boolean;
  onPick: (uri: string) => void;
}

export function PhotoButtons({ isLoading = false, onPick }: PhotoButtonsProps) {
  const t = useTranslations('mobile');
  const [hasFailed, setHasFailed] = useState(false);
  const pick = (source: 'camera' | 'library') => {
    setHasFailed(false);
    pickPhoto(source).then(
      (uri) => uri && onPick(uri),
      () => setHasFailed(true),
    );
  };
  return (
    <View style={styles.column}>
      {hasFailed && <Alert>{t('photoFailed')}</Alert>}
      <Button
        variant="outline"
        label={t('takePhoto')}
        isLoading={isLoading}
        onPress={() => pick('camera')}
      />
      <Button
        variant="link"
        label={t('choosePhoto')}
        disabled={isLoading}
        onPress={() => pick('library')}
      />
    </View>
  );
}

const styles = StyleSheet.create({ column: { gap: 4 } });
