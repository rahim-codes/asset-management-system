import { StyleSheet, View } from 'react-native';
import { Text } from './text';

export interface StatItem {
  label: string;
  value: string;
  isBad?: boolean;
}

/** Numbers, two next to each other. */
export function Stats({ items }: { items: StatItem[] }) {
  return (
    <View style={styles.grid}>
      {items.map(({ label, value, isBad }) => (
        <View key={label} accessible style={styles.item}>
          <Text size="xl" weight="bold" color={isBad ? 'dangerInk' : 'ink'}>
            {value}
          </Text>
          <Text size="sm" color="inkMuted">
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  item: { width: '50%', paddingRight: 8 },
});
