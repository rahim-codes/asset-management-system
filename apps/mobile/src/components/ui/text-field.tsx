import type { ComponentRef, Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useColors } from '@/features/preferences/preferences-provider';
import { FONTS } from '@/theme/fonts';
import { Text } from './text';

export interface TextFieldProps extends Omit<TextInputProps, 'ref'> {
  label: string;
  hint?: string;
  error?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export function TextField({ label, hint, error, style, ...props }: TextFieldProps) {
  const colors = useColors();
  const note = error ?? hint;
  return (
    <View style={styles.field}>
      <Text weight="semibold">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={note}
        placeholderTextColor={colors.inkMuted}
        style={[
          styles.input,
          {
            color: colors.ink,
            backgroundColor: colors.surface,
            borderColor: error ? colors.dangerInk : colors.lineStrong,
          },
          style,
        ]}
        {...props}
      />
      {note && (
        <Text size="sm" color={error ? 'dangerInk' : 'inkMuted'}>
          {note}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: FONTS.regular,
    fontSize: 16,
  },
});
