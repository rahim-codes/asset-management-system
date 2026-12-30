import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTranslations } from 'use-intl';
import { Text } from '@/components/ui/text';
import { useColors } from '@/features/preferences/preferences-provider';

/** The asset tag with a barcode, as on the web. */
export function Logo() {
  const t = useTranslations('app');
  const colors = useColors();
  return (
    <View style={styles.row}>
      <Svg viewBox="0 0 28 20" width={36} height={26}>
        <Path d="M6 0h19a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H6l-6-5.5v-9z" fill={colors.brandInk} />
        <Circle cx="7" cy="10" r="1.8" fill={colors.canvas} />
        <Path d="M12 5.5v9M15.5 5.5v9M19 5.5v9M22.5 5.5v9" stroke={colors.canvas} strokeWidth="2" />
      </Svg>
      <Text size="lg" weight="bold" color="brandInk">
        {t('name')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
