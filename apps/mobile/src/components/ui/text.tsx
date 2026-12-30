import { Text as NativeText, type TextProps as NativeTextProps } from 'react-native';
import { useColors } from '@/features/preferences/preferences-provider';
import type { Colors } from '@/theme/colors';
import { FONTS } from '@/theme/fonts';

const SIZES = { sm: 14, md: 16, lg: 18, xl: 22, title: 28 };

export interface TextProps extends NativeTextProps {
  size?: keyof typeof SIZES;
  weight?: keyof typeof FONTS;
  color?: keyof Colors;
}

export function Text({
  size = 'md',
  weight = 'regular',
  color = 'ink',
  style,
  ...props
}: TextProps) {
  const colors = useColors();
  const fontSize = SIZES[size];
  return (
    <NativeText
      style={[
        // Bangla letters reach higher and lower than Latin ones.
        { fontFamily: FONTS[weight], fontSize, lineHeight: fontSize * 1.45, color: colors[color] },
        style,
      ]}
      {...props}
    />
  );
}
