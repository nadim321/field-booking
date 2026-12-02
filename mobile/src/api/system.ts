import { apiRequest } from '../lib/http';
import type { CancellationPolicy, PublicSettings } from './types';

export function getBookingPolicy() {
  return apiRequest<CancellationPolicy>('/booking-policy');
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
