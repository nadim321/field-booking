import { useState } from 'react';
import { Stack, router } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { StyleSheet, Text, View } from 'react-native';
import { requestOtp, verifyOtp } from '../api/customer';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n/I18nProvider';
import { ApiError, errorMessage } from '../lib/http';
import { Button } from '../shared/components/Button';
import { Field } from '../shared/components/Field';
import { Screen } from '../shared/components/Screen';
import type { Palette } from '../theme/tokens';
import { spacing } from '../theme/tokens';

import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
export default function LoginCustomer() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useI18n();
  const { signInCustomer } = useAuth();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    setBusy(true);
    setError(null);
    try {
      const result = await requestOtp(phone);
      setSent(true);
      setDebugCode(result.debug_code ?? null);
    } catch (err) {
      // Demo-code mode rejects OTP requests but accepts the fixed code 123456.
      if (err instanceof ApiError && err.status === 409) {
        setSent(true);
        setDebugCode('123456');
        return;
      }
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setError(null);
    try {
      const result = await verifyOtp(phone, code);
      await signInCustomer(result);
      router.replace('/customer');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: t('customer'), headerShown: true }} />
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <MaterialIcons name="sms" size={28} color={colors.primaryDark} />
        </View>
        <Text style={styles.title}>{sent ? t('codeLabel') : t('phoneLabel')}</Text>
        <Text style={styles.subtitle}>{sent ? t('codeSent') : t('phoneSubtitle')}</Text>
      </View>

      {!sent ? (
        <Field
          label={t('phoneLabel')}
          value={phone}
          onChangeText={setPhone}
          placeholder={t('phonePlaceholder')}
          keyboardType="phone-pad"
        />
      ) : (
        <>
          <Text style={styles.notice}>{t('codeSent')}</Text>
          <Field
            label={t('codeLabel')}
            value={code}
            onChangeText={setCode}
            placeholder={t('codePlaceholder')}
            keyboardType="number-pad"
          />
          {debugCode && <Text style={styles.debug}>{t('demoHint')} {debugCode}</Text>}
        </>
      )}

      {error && (
        <View style={styles.errorBanner}>
          <MaterialIcons name="error-outline" size={18} color={colors.danger} />
          <Text style={styles.error}>{error}</Text>
        </View>
      )}

      <View style={styles.actions}>
        {!sent ? (
          <Button title={t('sendCode')} onPress={sendCode} loading={busy} disabled={!phone.trim()} />
        ) : (
          <>
            <Button title={t('verify')} onPress={verify} loading={busy} disabled={code.length !== 6} />
            <Button
              title={t('resend')}
              variant="secondary"
              onPress={sendCode}
              disabled={busy}
            />
          </>
        )}
      </View>

      <Text style={styles.hint}>{t('changeRole')}</Text>
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  hero: { alignItems: 'center', gap: 8, paddingVertical: spacing.lg },
  heroIcon: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center' },
  subtitle: { fontSize: 14, color: colors.muted, textAlign: 'center' },
  notice: { color: colors.primaryDark, fontSize: 14 },
  debug: { color: colors.warning, fontSize: 13 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fee2e2', borderRadius: 10, padding: spacing.md },
  error: { color: colors.danger, flexShrink: 1 },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
  hint: { color: colors.muted, fontSize: 13, marginTop: 'auto' },
});
