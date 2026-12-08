import { useEffect, useState } from 'react';
import { Stack, router } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { listTurfs, type Turf } from '../api/directory';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n/I18nProvider';
import { errorMessage } from '../lib/http';
import { getSelectedHost, setSelectedHost } from '../lib/tenant';
import { Screen } from '../shared/components/Screen';
import type { Palette } from '../theme/tokens';
import { radius, shadow, spacing, typography } from '../theme/tokens';

import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

export default function TurfPicker() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useI18n();
  const { session, signOut } = useAuth();
  const [turfs, setTurfs] = useState<Turf[]>([]);
  const [selectedHost, setSelectedHostState] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([listTurfs(), getSelectedHost()])
      .then(([list, host]) => {
        if (!active) return;
        setTurfs(list);
        setSelectedHostState(host);
        setLoading(false);
      })
      .catch(err => {
        if (!active) return;
        setError(errorMessage(err));
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function choose(turf: Turf) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await setSelectedHost(turf.host);
      // A token is bound to its issuing turf — never carry it across.
      if (session) await signOut();
      setSelectedHostState(turf.host);
      router.replace('/welcome');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: t('turfPicker') }} />
      <Text style={styles.title}>{t('turfPicker')}</Text>
      <Text style={styles.subtitle}>{t('turfPickerSubtitle')}</Text>

      {loading && <Text style={styles.hint}>{t('loadingTurfs')}</Text>}
      {!loading && turfs.length === 0 && <Text style={styles.hint}>{t('noTurfs')}</Text>}

      {turfs.map(turf => {
        const active = turf.host === selectedHost;
        return (
          <Pressable
            key={turf.id}
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void choose(turf)}
            style={({ pressed }) => [styles.card, pressed && styles.pressed, active && styles.cardActive]}
          >
            <View style={[styles.icon, { backgroundColor: active ? colors.primary : colors.primaryLight }]}>
              <MaterialIcons
                name={active ? 'check-circle' : 'sports-soccer'}
                size={22}
                color={active ? colors.white : colors.primaryDark}
              />
            </View>
            <View style={styles.cardCopy}>
              <Text style={styles.cardTitle}>{turf.name}</Text>
              <Text style={styles.cardHost}>{turf.host.replace(/^https?:\/\//, '')}</Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={colors.muted} />
          </Pressable>
        );
      })}

      {error && <Text style={styles.error}>{error}</Text>}
      {session && <Text style={styles.hint}>{t('turfSwitchNote')}</Text>}
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  title: { fontSize: typography.title, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: spacing.lg },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm, ...shadow.md,
  },
  cardActive: { borderColor: colors.primary, borderWidth: 2 },
  icon: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  cardCopy: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  cardHost: { fontSize: 12, color: colors.muted },
  pressed: { opacity: 0.8 },
  hint: { color: colors.muted, fontSize: 13, marginTop: spacing.md },
  error: { color: colors.danger, fontSize: 13, marginTop: spacing.md },
});
