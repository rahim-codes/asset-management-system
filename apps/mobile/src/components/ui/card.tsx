import { StyleSheet, View, type ViewProps } from 'react-native';
import { useColors } from '@/features/preferences/preferences-provider';

export function Card({ style, ...props }: ViewProps) {
  const colors = useColors();
  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }, style]}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 16 },
});
