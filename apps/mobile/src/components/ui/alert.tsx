import { StyleSheet, View } from 'react-native';
import { useColors } from '@/features/preferences/preferences-provider';
import { Text } from './text';

export function Alert({ children }: { children: string }) {
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[styles.box, { backgroundColor: useColors().dangerSoft }]}
    >
      <Text color="dangerInk">{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
});
