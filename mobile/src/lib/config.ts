import { Platform } from 'react-native';
import Constants from 'expo-constants';

/**
 * Backend origin comes from EXPO_PUBLIC_API_ORIGIN (set in .env / EAS).
 * Defaults target a backend running on the development machine.
 */
function resolveOrigin(): string {
  // The Android emulator address (10.0.2.2) is unreachable from a desktop
  // browser, so web uses its own env var / localhost default.
  const configured = Platform.OS === 'web'
    ? process.env.EXPO_PUBLIC_API_ORIGIN_WEB?.trim()
    : process.env.EXPO_PUBLIC_API_ORIGIN?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (Platform.OS === 'android') return 'http://10.0.2.2:5000';
  return 'http://localhost:5000';
}

export const API_BASE_URL = `${resolveOrigin()}/api`;

export const APP_NAME = 'Kickoff Arena';

export const PROJECT_ID: string | undefined =
  Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
