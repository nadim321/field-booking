import { apiRequest } from '../lib/http';
import type { CancellationPolicy, MobileConfig, PublicSettings } from './types';

export function getBookingPolicy() {
  return apiRequest<CancellationPolicy>('/booking-policy');
}

/** Runtime/config flags + optional minimum-version gate for the mobile app. */
export function getMobileConfig() {
  return apiRequest<MobileConfig>('/mobile/config');
}

/** Public venue branding + current policy + auth feature flags. */
export function getPublicSettings() {
  return apiRequest<PublicSettings>('/settings/public');
}

export function registerDeviceToken(
  token: string,
  input: { expo_push_token: string; platform: 'ios' | 'android'; role: 'customer' | 'staff' },
) {
  return apiRequest<{ message?: string }>('/mobile/device-token', {
    method: 'POST',
    token,
    body: input,
  });
}
