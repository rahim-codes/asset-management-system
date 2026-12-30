import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';
import { useColors } from '@/features/preferences/preferences-provider';
import { Text } from './text';

interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  variant?: 'primary' | 'outline' | 'danger' | 'link';
  isLoading?: boolean;
}

export function Button({
  label,
  variant = 'primary',
  isLoading = false,
  disabled,
  ...props
}: ButtonProps) {
  const colors = useColors();
  const isOff = disabled || isLoading;
  const look = {
    primary: { ink: 'onBrand', box: { backgroundColor: colors.brand } },
    outline: { ink: 'brandInk', box: { borderWidth: 1, borderColor: colors.brandInk } },
    danger: { ink: 'dangerInk', box: { borderWidth: 1, borderColor: colors.dangerInk } },
    link: { ink: 'brandInk', box: {} },
  } as const;
  const { ink, box } = look[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(isOff), busy: isLoading }}
      disabled={isOff}
      style={({ pressed }) => [styles.button, box, (pressed || isOff) && styles.dimmed]}
      {...props}
    >
      {isLoading && <ActivityIndicator color={colors[ink]} />}
      <Text
        weight="semibold"
        color={ink}
        style={[styles.label, variant === 'link' && styles.underlined]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  dimmed: { opacity: 0.6 },
  label: { textAlign: 'center', flexShrink: 1 },
  underlined: { textDecorationLine: 'underline' },
});
