import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { staffLogin } from '../api/staff';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n/I18nProvider';
import { errorMessage } from '../lib/http';
import { Button } from '../shared/components/Button';
import { Field } from '../shared/components/Field';
import { Screen } from '../shared/components/Screen';
import { colors, spacing } from '../theme/tokens';

export default function LoginStaff() {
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
      <Text style={styles.title}>{t('staffTitle')}</Text>
      <Field label={t('username')} value={username} onChangeText={setUsername} autoCorrect={false} />
      <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry />
      {error && <Text style={styles.error}>{error}</Text>}
      <View style={styles.actions}>
        <Button title={t('signIn')} onPress={login} loading={busy} disabled={!username.trim() || !password} />
      </View>
      <Text style={styles.hint}>{t('changeRole')}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  error: { color: colors.danger },
  actions: { marginTop: spacing.sm },
  hint: { color: colors.muted, fontSize: 13, marginTop: 'auto' },
});
