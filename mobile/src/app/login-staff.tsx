import { useState } from 'react';
import { Stack, router } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { StyleSheet, Text, View } from 'react-native';
import { staffLogin } from '../api/staff';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n/I18nProvider';
import { errorMessage } from '../lib/http';
import { Button } from '../shared/components/Button';
import { Field } from '../shared/components/Field';
import { Screen } from '../shared/components/Screen';
import type { Palette } from '../theme/tokens';
import { spacing } from '../theme/tokens';

import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
export default function LoginStaff() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useI18n();
  const { signInStaff } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function login() {
    setBusy(true);
    setError(null);
    try {
      const result = await staffLogin(username.trim(), password);
      await signInStaff(result);
      router.replace('/staff');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: t('staff'), headerShown: true }} />
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <MaterialIcons name="admin-panel-settings" size={28} color="#4338ca" />
        </View>
        <Text style={styles.title}>{t('staffTitle')}</Text>
        <Text style={styles.subtitle}>{t('staffSubtitle')}</Text>
      </View>
      <Field label={t('username')} value={username} onChangeText={setUsername} autoCorrect={false} />
      <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry />
      {error && (
        <View style={styles.errorBanner}>
          <MaterialIcons name="error-outline" size={18} color={colors.danger} />
          <Text style={styles.error}>{error}</Text>
        </View>
      )}
      <View style={styles.actions}>
        <Button title={t('signIn')} onPress={login} loading={busy} disabled={!username.trim() || !password} />
      </View>
      <Text style={styles.hint}>{t('changeRole')}</Text>
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  hero: { alignItems: 'center', gap: 8, paddingVertical: spacing.lg },
  heroIcon: { width: 56, height: 56, borderRadius: 16, backgroundColor: '#e0e7ff', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center' },
  subtitle: { fontSize: 14, color: colors.muted, textAlign: 'center' },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fee2e2', borderRadius: 10, padding: spacing.md },
  error: { color: colors.danger, flexShrink: 1 },
  actions: { marginTop: spacing.sm },
  hint: { color: colors.muted, fontSize: 13, marginTop: 'auto' },
});
