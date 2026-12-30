import Constants, { ExecutionEnvironment } from 'expo-constants';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useSession } from '@/features/auth/session';
import { api } from '@/lib/api-client';
import { screenOf } from './alert-api';

type Notifications = typeof import('expo-notifications');
/** The API sends to this one. */
const CHANNEL = 'default';

/** Set by "eas init". Without it nobody can send to this app. */
const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)
  ?.projectId;
/** Expo Go on Android can not get push messages, and already loading the library there fails. */
const canPush =
  Platform.OS !== 'web' &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient &&
  Boolean(projectId);

function open(response: { notification: { request: { content: { data?: object } } } } | null) {
  const { path } = (response?.notification.request.content.data ?? {}) as { path?: unknown };
  const screen = screenOf(typeof path === 'string' ? path : null);
  if (screen) router.push(screen);
}

async function register({
  getExpoPushTokenAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  AndroidImportance,
}: Notifications): Promise<void> {
  // Android asks the user only after there is a channel.
  if (Platform.OS === 'android') {
    await setNotificationChannelAsync(CHANNEL, {
      name: Constants.expoConfig?.name ?? CHANNEL,
      importance: AndroidImportance.HIGH,
    });
  }
  if (!(await requestPermissionsAsync()).granted) return;
  const { data: pushToken } = await getExpoPushTokenAsync({ projectId });
  await api('/my-alerts/devices', { method: 'POST', body: { pushToken } });
}

/** MB-09: messages also when the app is closed. The list in the app works without them. */
export function usePush() {
  const { data: user } = useSession();
  const userId = user && !user.mustChangePassword ? user.id : null;
  useEffect(() => {
    if (!canPush || !userId) return;
    let isGone = false;
    let stop = () => {};
    const start = async () => {
      const notifications = await import('expo-notifications');
      if (isGone) return;
      notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
      const listener = notifications.addNotificationResponseReceivedListener(open);
      stop = () => listener.remove();
      // Pressing a message can also be what started the app.
      open(notifications.getLastNotificationResponse());
      notifications.clearLastNotificationResponse();
      await register(notifications);
    };
    // Without internet or Google services: it tries again the next time the app starts.
    start().catch(() => undefined);
    return () => {
      isGone = true;
      stop();
    };
  }, [userId]);
}
