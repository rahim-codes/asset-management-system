import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Linking, StyleSheet, Vibration, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { useColors } from '@/features/preferences/preferences-provider';

/** The two kinds of sticker this software prints. */
const CODES = { barcodeTypes: ['qr', 'code128'] } as const;

/** Reads one sticker each time the screen opens. The camera is off while another screen is on top. */
export function StickerCamera({ onRead }: { onRead: (text: string) => void }) {
  const t = useTranslations('mobile');
  const colors = useColors();
  const [permission, askPermission] = useCameraPermissions();
  const [isOnTop, setIsOnTop] = useState(false);
  const [hasLight, setHasLight] = useState(false);
  /** The camera sees the same sticker many times in a second. */
  const isDone = useRef(false);

  useFocusEffect(
    useCallback(() => {
      isDone.current = false;
      setIsOnTop(true);
      return () => {
        setIsOnTop(false);
        setHasLight(false);
      };
    }, []),
  );

  if (!permission) return null;
  if (!permission.granted) {
    return (
      <>
        <Notice>{t(permission.canAskAgain ? 'cameraNeeded' : 'cameraBlocked')}</Notice>
        {permission.canAskAgain ? (
          <Button label={t('allowCamera')} onPress={() => void askPermission()} />
        ) : (
          <Button label={t('openSettings')} onPress={() => void Linking.openSettings()} />
        )}
      </>
    );
  }
  return (
    <>
      <View style={[styles.frame, { backgroundColor: colors.panel }]}>
        {isOnTop && (
          <CameraView
            style={styles.camera}
            facing="back"
            enableTorch={hasLight}
            barcodeScannerSettings={{ barcodeTypes: [...CODES.barcodeTypes] }}
            onBarcodeScanned={({ data }) => {
              if (isDone.current || !data) return;
              isDone.current = true;
              Vibration.vibrate(60);
              onRead(data);
            }}
          />
        )}
      </View>
      <Button
        variant="outline"
        label={t(hasLight ? 'lightOff' : 'lightOn')}
        onPress={() => setHasLight(!hasLight)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 1, borderRadius: 16, overflow: 'hidden' },
  camera: { flex: 1 },
});
