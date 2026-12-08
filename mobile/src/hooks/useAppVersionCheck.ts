import { useEffect, useRef } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import * as Application from 'expo-application';

import { getMobileConfig } from '../api/system';
import { useI18n } from '../i18n/I18nProvider';

const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.kickoffarena.mobile';

function parseVersion(value: unknown): number[] | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const nums = value.trim().replace(/^v/i, '').split('.').map((part) => Number.parseInt(part, 10));
  return nums.length > 0 && nums.every((n) => Number.isFinite(n)) ? nums : null;
}

function isOutdated(current: unknown, minimum: unknown): boolean {
  const a = parseVersion(current);
  const b = parseVersion(minimum);
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const left = a[i] ?? 0;
    const right = b[i] ?? 0;
    if (left < right) return true;
    if (left > right) return false;
  }
  return false;
}

function currentVersion(): string {
  try {
    const version = Application.nativeApplicationVersion;
    if (version) return version;
  } catch {
    // fall through to the bundled app.json version
  }
  return '0.0.0';
}

/**
 * Asks `/api/mobile/config` for the minimum supported app version and prompts
 * the user to update when the installed build is older. A failed/unavailable
 * config request is ignored so the app keeps working offline.
 */
export function useAppVersionCheck() {
  const { t } = useI18n();
  const checked = useRef(false);

  useEffect(() => {
    if (checked.current || Platform.OS === 'web') return;
    checked.current = true;

    void getMobileConfig()
      .then((config) => {
        const minimum = (config.min_app_version || '').trim();
        if (!minimum) return;
        const installed = currentVersion();
        if (!isOutdated(installed, minimum)) return;

        const message = t('updateMessage')
          .replace('{current}', installed)
          .replace('{required}', minimum);
        const configured = (config.update_url || '').trim();
        const url = configured || (Platform.OS === 'android' ? PLAY_STORE_URL : '');

        const buttons = url
          ? [
              { text: t('later'), style: 'cancel' as const },
              {
                text: t('updateNow'),
                onPress: () => void Linking.openURL(url),
              },
            ]
          : [{ text: t('ok'), style: 'cancel' as const }];

        Alert.alert(t('updateTitle'), message, buttons);
      })
      .catch(() => {
        /* update check must never block the app */
      });
  }, [t]);
}
