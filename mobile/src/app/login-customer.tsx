import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { requestOtp, verifyOtp } from '../api/customer';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n/I18nProvider';
import { ApiError, errorMessage } from '../lib/http';
import { Button } from '../shared/components/Button';
import { Field } from '../shared/components/Field';
import { Screen } from '../shared/components/Screen';
import { colors, spacing } from '../theme/tokens';

export default function LoginCustomer() {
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
      <Text style={styles.title}>{sent ? t('codeLabel') : t('phoneLabel')}</Text>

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

      {error && <Text style={styles.error}>{error}</Text>}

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

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  notice: { color: colors.primaryDark, fontSize: 14 },
  debug: { color: colors.warning, fontSize: 13 },
  error: { color: colors.danger },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
  hint: { color: colors.muted, fontSize: 13, marginTop: 'auto' },
});
