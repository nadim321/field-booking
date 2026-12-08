/**
 * Web preview stub. expo-notifications only supports Android/iOS — Metro
 * resolves this file instead of notifications.ts when bundling for web.
 * Keep these signatures in sync with notifications.ts so any platform import
 * resolves to a real function rather than undefined.
 */
export async function ensureNotificationChannel(): Promise<void> {
  // Notification channels are Android-only.
}

export function useNotificationChannel(): void {
  // No-op on web.
}

export async function registerPushToken(_token: string, _role: 'customer' | 'staff'): Promise<void> {
  // Notifications are unavailable on web.
}

export function usePushRegistration(): void {
  // No-op on web.
}

export function useNotificationObserver(): void {
  // No-op on web.
}
