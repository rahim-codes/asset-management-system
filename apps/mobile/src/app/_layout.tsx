import { ApiError } from '@ams/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { usePush } from '@/features/alerts/push';
import { SESSION_KEY, useSession, useWatchSessionEnd } from '@/features/auth/session';
import { ServerUnreachable } from '@/features/auth/server-unreachable';
import { outbox } from '@/features/offline/outbox';
import { KEEP_MS, keepQueries, restoreQueries } from '@/features/offline/query-cache';
import { reportDrafts } from '@/features/offline/report-drafts';
import { useOutboxSender } from '@/features/offline/use-outbox';
import { PreferencesProvider, usePreferences } from '@/features/preferences/preferences-provider';
import { endOldSession } from '@/lib/api-client';
import { useRefreshOnReturn } from '@/lib/use-refresh-on-return';
import { FONT_FILES, FONTS } from '@/theme/fonts';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: KEEP_MS,
      retry: (failures, error) =>
        failures < 2 && error instanceof ApiError && error.code === 'NETWORK_ERROR',
    },
  },
});

/** What the phone kept: the last answers of the server, and what was not sent yet. */
async function openSaved() {
  await Promise.all([restoreQueries(queryClient), outbox.load(), reportDrafts.load()]);
  // It never gets old by itself, but the role of the user may have changed.
  await queryClient.invalidateQueries({ queryKey: SESSION_KEY });
}

export default function RootLayout() {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    void openSaved().finally(() => setIsOpen(true));
    void endOldSession();
    return keepQueries(queryClient);
  }, []);
  const [hasFonts, fontError] = useFonts(FONT_FILES);
  // Without the font the phone's own letters still work.
  if (!isOpen || (!hasFonts && !fontError)) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider>
        <Screens />
      </PreferencesProvider>
    </QueryClientProvider>
  );
}

function Screens() {
  const { colors, isDark } = usePreferences();
  const { data: user, errorUpdateCount } = useSession();
  const hasFailed = user === undefined && errorUpdateCount > 0;
  const isStarting = user === undefined && !hasFailed;
  useWatchSessionEnd();
  useRefreshOnReturn();
  useOutboxSender();
  usePush();

  useEffect(() => {
    if (!isStarting) SplashScreen.hide();
  }, [isStarting]);
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.canvas);
  }, [colors]);

  const withHeader = {
    headerShown: true,
    title: '',
    headerStyle: { backgroundColor: colors.surface },
    headerTintColor: colors.brandInk,
    headerTitleStyle: { fontFamily: FONTS.semibold, color: colors.ink },
    headerShadowVisible: false,
  };

  if (isStarting) return null;
  if (hasFailed) return <ServerUnreachable />;
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}
      >
        <Stack.Protected guard={!user}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Protected guard={Boolean(user?.mustChangePassword)}>
          <Stack.Screen name="new-password" />
        </Stack.Protected>
        <Stack.Protected guard={Boolean(user && !user.mustChangePassword)}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="change-password" />
          <Stack.Screen name="alerts" options={withHeader} />
          <Stack.Screen name="asset/[code]" options={withHeader} />
          <Stack.Screen name="audits" options={withHeader} />
          <Stack.Screen name="audit/[auditNo]" options={withHeader} />
          <Stack.Screen name="transfers" options={withHeader} />
          <Stack.Screen name="transfer/new" options={withHeader} />
          <Stack.Screen name="ticket/new" options={withHeader} />
          <Stack.Screen name="ticket/[ticketNo]" options={withHeader} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
