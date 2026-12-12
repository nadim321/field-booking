import Constants from 'expo-constants';
import { defaultApiOrigin, getSelectedHost } from './tenant';

/**
 * API origin for normal requests: the turf the customer selected in the app.
 * Falls back to EXPO_PUBLIC_API_ORIGIN (single-turf installs / first launch),
 * unless EXPO_PUBLIC_FORCE_API_ORIGIN=1 in a development build, in which case
 * the bundled origin always wins.
 */
export async function getApiBaseUrl(): Promise<string> {
  return `${await getSelectedHost()}/api`;
}

/**
 * The directory lives on the central host and is host-agnostic on the server.
 * It deliberately does not follow the selected tenant host.
 */
export function getDirectoryApiBaseUrl(): string {
  return `${defaultApiOrigin()}/api`;
}

export const APP_NAME = 'Kickoff Arena';

export const PROJECT_ID: string | undefined =
  Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
