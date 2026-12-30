import { Tabs } from 'expo-router';
import House from 'lucide-react-native/icons/house';
import ScanLine from 'lucide-react-native/icons/scan-line';
import Settings from 'lucide-react-native/icons/settings';
import Wrench from 'lucide-react-native/icons/wrench';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslations } from 'use-intl';
import { useCan } from '@/features/auth/session';
import { useColors } from '@/features/preferences/preferences-provider';
import { FONTS } from '@/theme/fonts';

export default function TabsLayout() {
  const t = useTranslations('mobile');
  const colors = useColors();
  const can = useCan();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.canvas },
        tabBarActiveTintColor: colors.brandInk,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          // Bangla letters need more height than the standard bar has.
          height: 64 + bottom,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontFamily: FONTS.semibold, fontSize: 13, lineHeight: 20 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('home'),
          tabBarIcon: ({ color, size }) => <House color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: t('scan'),
          // Null takes the tab away for who may not use it.
          href: can('assets.view', 'tickets.add') ? undefined : null,
          tabBarIcon: ({ color, size }) => <ScanLine color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="tickets"
        options={{
          title: t('tickets'),
          href: can('tickets.view') ? undefined : null,
          tabBarIcon: ({ color, size }) => <Wrench color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('settings'),
          tabBarIcon: ({ color, size }) => <Settings color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
