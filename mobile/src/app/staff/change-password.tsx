import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { changePassword } from '../../api/admin';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { errorMessage } from '../../lib/http';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { Screen } from '../../shared/components/Screen';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing } from '../../theme/tokens';

import { useThemedStyles } from '../../theme/ThemeProvider';
export default function ChangePasswordScreen() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save() {
    if (session?.role !== 'staff') return;
    setError(null); setNotice(null);
    if (next !== confirm) { setError(t('passwordsMismatch')); return; }
    setBusy(true);
    try {
      const result = await changePassword(session.token, current, next);
      setNotice(result.message || t('saved'));
      setCurrent(''); setNext(''); setConfirm('');
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <Screen>
      <Text style={styles.heading}>{t('changePassword')}</Text>
      <View style={styles.card}>
        <Field label={t('currentPassword')} value={current} onChangeText={setCurrent} secureTextEntry />
        <Field label={t('newPassword')} value={next} onChangeText={setNext} secureTextEntry />
        <Field label={t('confirmPassword')} value={confirm} onChangeText={setConfirm} secureTextEntry />
        {!!error && <Text style={styles.error}>{error}</Text>}
        {!!notice && <Text style={styles.notice}>{notice}</Text>}
        <Button
          title={t('changePassword')}
          onPress={save}
          loading={busy}
          disabled={!current || !next || !confirm}
        />
      </View>
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 12, ...shadow.md},
  error: { color: colors.danger },
  notice: { color: colors.success },
});
