/**
 * Web preview stub. expo-notifications only supports Android/iOS — Metro
 * resolves this file instead of notifications.ts when bundling for web.
 */
export async function registerPushToken(_token: string, _role: 'customer' | 'staff'): Promise<void> {
  // Notifications are unavailable on web.
}

export function usePushRegistration(): void {
  // No-op on web.
}

export function useNotificationObserver(): void {
  // No-op on web.
}
