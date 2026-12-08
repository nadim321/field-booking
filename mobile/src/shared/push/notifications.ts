import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { PROJECT_ID } from '../../lib/config';
import { registerDeviceToken } from '../../api/system';
import { useAuth } from '../../auth/AuthProvider';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * Android needs an explicit channel before notifications can show. app.json
 * only names the default channel; this creates it with the brand colour and
 * importance so push/booking alerts behave consistently on every device.
 * Android 13+ also requires a channel to exist before the permission prompt
 * appears, so token registration awaits this too.
 */
export async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('kickoff-arena', {
    name: 'Kickoff Arena',
    description: 'Booking updates and reminders',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#15803d',
  });
}

export function useNotificationChannel(): void {
  useEffect(() => {
    void ensureNotificationChannel();
  }, []);
}

/** Expo Push token registration — best effort, never blocks app usage. */
export async function registerPushToken(token: string, role: 'customer' | 'staff'): Promise<void> {
  if (!PROJECT_ID) return;
  try {
    await ensureNotificationChannel();
    const current = await Notifications.getPermissionsAsync();
    if (current.status !== 'granted') {
      const request = await Notifications.requestPermissionsAsync();
      if (request.status !== 'granted') return;
    }
    const pushToken = await Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID });
    await registerDeviceToken(token, {
      expo_push_token: pushToken.data,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      role,
    });
  } catch {
    // No credentials, offline, or the optional backend endpoint is absent.
  }
}

export function usePushRegistration(): void {
  const { session } = useAuth();
  useEffect(() => {
    if (session) void registerPushToken(session.token, session.role);
  }, [session]);
}

/** Tap a notification → navigate using the url carried in its data payload. */
export function useNotificationObserver(): void {
  const last = Notifications.useLastNotificationResponse();
  const { session } = useAuth();

  useEffect(() => {
    if (!session || !last) return;
    const url = last.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) {
      router.push(url as never);
      void (Notifications as unknown as { clearLastNotificationResponseAsync?: () => Promise<void> })
        .clearLastNotificationResponseAsync?.();
    }
  }, [last, session]);
}
