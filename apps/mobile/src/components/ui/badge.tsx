import { StyleSheet, View } from 'react-native';
import { useColors } from '@/features/preferences/preferences-provider';
import { Text } from './text';

const TONES = {
  good: { box: 'brandSoft', ink: 'brandInk' },
  neutral: { box: 'surfaceMuted', ink: 'inkMuted' },
  warn: { box: 'dangerSoft', ink: 'dangerInk' },
} as const;

export function Badge({ tone, children }: { tone: keyof typeof TONES; children: string }) {
  const { box, ink } = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: useColors()[box] }]}>
      <Text size="sm" weight="semibold" color={ink}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', borderRadius: 4, paddingHorizontal: 8, paddingVertical: 1 },
});
