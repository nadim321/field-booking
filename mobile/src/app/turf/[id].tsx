import { useEffect, useRef, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { findTurf, listTurfs } from '../../api/directory';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { errorMessage } from '../../lib/http';
import { setSelectedHost } from '../../lib/tenant';
import type { Palette } from '../../theme/tokens';
import { spacing } from '../../theme/tokens';

import { useTheme, useThemedStyles } from '../../theme/ThemeProvider';

/**
 * QR / deep-link entry: kickoffarena://app/turf/<tenant-id>
 * Expo Router maps the path after the custom scheme host to this route.
 */
export default function TurfDeepLink() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, signOut } = useAuth();
  const done = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void (async () => {
      try {
        const turf = findTurf(await listTurfs(), id);
        if (!turf) {
          setError(t('turfNotFound'));
          return;
        }
        await setSelectedHost(turf.host);
        if (session) await signOut();
        router.replace('/welcome');
      } catch (err) {
        setError(errorMessage(err));
      }
    })();
  }, [id, session, signOut, t]);

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ title: t('turf'), headerShown: false }} />
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : (
        <>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.hint}>{t('loadingTurfs')}</Text>
        </>
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, backgroundColor: colors.background },
  hint: { color: colors.muted, fontSize: 14 },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center', paddingHorizontal: spacing.lg },
});
