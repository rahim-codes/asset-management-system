import { AnekBangla_400Regular } from '@expo-google-fonts/anek-bangla/400Regular';
import { AnekBangla_600SemiBold } from '@expo-google-fonts/anek-bangla/600SemiBold';
import { AnekBangla_700Bold } from '@expo-google-fonts/anek-bangla/700Bold';

/** On a phone each weight is a font of its own; fontWeight does not pick one. */
export const FONTS = {
  regular: 'AnekBangla_400Regular',
  semibold: 'AnekBangla_600SemiBold',
  bold: 'AnekBangla_700Bold',
} as const;

export const FONT_FILES = { AnekBangla_400Regular, AnekBangla_600SemiBold, AnekBangla_700Bold };
