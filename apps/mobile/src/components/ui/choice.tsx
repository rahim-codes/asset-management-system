import { Pressable, StyleSheet, View } from 'react-native';
import { useColors } from '@/features/preferences/preferences-provider';
import { Text } from './text';

interface ChoiceProps<T extends string> {
  /** Without it the options must speak for themselves. */
  label?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** A few options side by side, of which one is chosen. */
export function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      {label && <Text weight="semibold">{label}</Text>}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        style={[styles.row, { backgroundColor: colors.surfaceMuted }]}
      >
        {options.map((option) => {
          const isChosen = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: isChosen }}
              onPress={() => onChange(option.value)}
              style={[styles.option, isChosen && { backgroundColor: colors.brand }]}
            >
              <Text weight="semibold" color={isChosen ? 'onBrand' : 'ink'}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  row: { flexDirection: 'row', borderRadius: 10, padding: 3 },
  option: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
