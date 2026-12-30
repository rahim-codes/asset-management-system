import { router } from 'expo-router';
import Bell from 'lucide-react-native/icons/bell';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Text } from '@/components/ui/text';
import { useColors } from '@/features/preferences/preferences-provider';
import { useAppAlerts } from './alert-api';

const MOST = 99;

/** Opens the list of alerts, and tells how many are new. */
export function AlertBell() {
  const t = useTranslations('mobile');
  const colors = useColors();
  const unread = useAppAlerts().data?.unread ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? t('newAlerts', { count: unread }) : t('alerts')}
      onPress={() => router.push('/alerts')}
      style={styles.button}
    >
      <Bell size={26} color={colors.ink} />
      {unread > 0 && (
        <View style={[styles.count, { backgroundColor: colors.dangerInk }]}>
          <Text size="sm" weight="bold" style={[styles.number, { color: colors.surface }]}>
            {unread > MOST ? `${MOST}+` : unread}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  count: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: { fontSize: 12, lineHeight: 18 },
});
