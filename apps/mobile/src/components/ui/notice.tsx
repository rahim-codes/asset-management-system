import { StyleSheet, View } from 'react-native';
import { useColors } from '@/features/preferences/preferences-provider';
import { Text } from './text';

/** Something good to know. For a problem use Alert. */
export function Notice({ children }: { children: string }) {
  return (
    <View style={[styles.box, { backgroundColor: useColors().brandSoft }]}>
      <Text color="brandInk">{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
});
