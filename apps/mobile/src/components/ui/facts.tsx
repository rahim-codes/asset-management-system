import { View } from 'react-native';
import { Text } from './text';

export type FactRow = [label: string, value: string | number | false | null | undefined];

/** Names and values below each other. What has no value is left out. */
export function Facts({ rows }: { rows: FactRow[] }) {
  return rows
    .filter(([, value]) => value)
    .map(([label, value]) => (
      <View key={label}>
        <Text size="sm" color="inkMuted">
          {label}
        </Text>
        <Text weight="semibold">{value}</Text>
      </View>
    ));
}
