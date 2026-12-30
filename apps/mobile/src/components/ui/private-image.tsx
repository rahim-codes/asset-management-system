import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { useColors } from '@/features/preferences/preferences-provider';
import { apiPicture } from '@/lib/api-client';
import { PICTURE, SHORT_MS } from '@/lib/query';
import { Text } from './text';

/** A picture only this user may see. Pressing it shows it on the whole screen. */
export function PrivateImage({ path, label }: { path: string; label: string }) {
  const t = useTranslations('mobile');
  const colors = useColors();
  const [isOpen, setIsOpen] = useState(false);
  const { data: uri, isError } = useQuery({
    queryKey: [PICTURE, path],
    queryFn: () => apiPicture(path),
    // The file behind one address never changes.
    staleTime: Infinity,
    gcTime: SHORT_MS,
  });
  if (isError) return <Text color="inkMuted">{t('photoNotLoaded')}</Text>;
  if (!uri) return <View style={[styles.image, { backgroundColor: colors.surfaceMuted }]} />;
  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={label}
        onPress={() => setIsOpen(true)}
      >
        <Image
          source={{ uri }}
          resizeMode="contain"
          style={[styles.image, { backgroundColor: colors.surfaceMuted }]}
        />
      </Pressable>
      {isOpen && (
        <Modal animationType="fade" onRequestClose={() => setIsOpen(false)} statusBarTranslucent>
          <Pressable
            accessibilityLabel={label}
            style={styles.full}
            onPress={() => setIsOpen(false)}
          >
            <Image source={{ uri }} resizeMode="contain" style={styles.fill} />
          </Pressable>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: 200, borderRadius: 8 },
  full: { flex: 1, backgroundColor: '#000' },
  fill: { flex: 1 },
});
