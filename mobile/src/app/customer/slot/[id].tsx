import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { confirmBooking, holdSlot, releaseHold } from '../../../api/customer';
import { getBookingPolicy } from '../../../api/system';
import type { CancellationPolicy, HoldResult } from '../../../api/types';
import { useAuth } from '../../../auth/AuthProvider';
import { useI18n } from '../../../i18n/I18nProvider';
import { displayDate } from '../../../lib/format';
import { errorMessage } from '../../../lib/http';
import { Button } from '../../../shared/components/Button';
import { Field } from '../../../shared/components/Field';
import { Screen } from '../../../shared/components/Screen';
import { ErrorView, LoadingView } from '../../../shared/components/StateViews';
import type { Palette } from '../../../theme/tokens';
import { radius, spacing } from '../../../theme/tokens';

import { useThemedStyles } from '../../../theme/ThemeProvider';
export default function BookSlot() {
  const styles = useThemedStyles(makeStyles);
  const { id, date } = useLocalSearchParams<{ id: string; date: string }>();
  const { session } = useAuth();
  const { t, language } = useI18n();
  const [policy, setPolicy] = useState<CancellationPolicy | null>(null);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState(session?.role === 'customer' ? session.customer.phone : '');
  const [team, setTeam] = useState('');
  const [email, setEmail] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hold = useRef<HoldResult | null>(null);

  useEffect(() => {
    let active = true;
    getBookingPolicy()
      .then((result) => { if (active) setPolicy(result); })
      .catch((err) => { if (active) setPolicyError(errorMessage(err)); });
    return () => { active = false; };
  }, []);

  useEffect(() => () => {
    if (hold.current) void releaseHold(hold.current.session_token).catch(() => undefined);
  }, []);

  const submit = useCallback(async () => {
    if (!policy || !session || session.role !== 'customer') return;
    setBusy(true);
    setError(null);
    try {
      if (!hold.current) hold.current = await holdSlot(Number(id), date);
      const result = await confirmBooking({
        slot_id: Number(id),
        booking_date: date,
        customer_name: name.trim(),
        customer_phone: phone.trim(),
        customer_email: email.trim() || undefined,
        team_name: team.trim() || undefined,
        session_token: hold.current.session_token,
        policy_accepted: true,
        policy_version: policy.version,
      }, session.token);
      hold.current = null;
      router.replace(`/customer/booking/${result.booking_id}` as never);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }, [policy, session, id, date, name, phone, email, team]);

  if (policyError) return <Screen><ErrorView message={policyError} /></Screen>;
  if (!policy) return <Screen><LoadingView /></Screen>;

  const lines = language === 'bn' && policy.bn?.length ? policy.bn : policy.en;

  return (
    <Screen>
      <Text style={styles.heading}>{t('bookingTitle')}</Text>
      <Text style={styles.date}>{displayDate(date)}</Text>
      <Text style={styles.notice}>{t('holdNotice')}</Text>

      <Field label={t('customerName')} value={name} onChangeText={setName} />
      <Field label={t('phoneLabel')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" editable={false} />
      <Field label={t('teamName')} value={team} onChangeText={setTeam} />
      <Field label={t('email')} value={email} onChangeText={setEmail} keyboardType="email-address" />

      <View style={styles.policy}>
        <Text style={styles.policyTitle}>{t('policyTitle')} · {t('version')} {policy.version}</Text>
        <ScrollView style={styles.policyList}>
          {lines.map((line, index) => (
            <Text key={index} style={styles.policyLine}>• {line}</Text>
          ))}
        </ScrollView>
      </View>

      <View style={styles.acceptRow}>
        <PressableCheckbox checked={accepted} onToggle={() => setAccepted((value) => !value)} />
        <Text style={styles.acceptText}>{t('policyAccept')}</Text>
      </View>

      {error && <Text style={styles.error}>{error}</Text>}
      <Button
        title={t('confirmBooking')}
        onPress={submit}
        loading={busy}
        disabled={!accepted || !name.trim() || !phone.trim()}
      />
    </Screen>
  );
}

function PressableCheckbox({ checked, onToggle }: { checked: boolean; onToggle: () => void }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.checkbox, checked && styles.checkboxOn]} onTouchStart={onToggle}>
      {checked && <Text style={styles.checkMark}>✓</Text>}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  date: { color: colors.muted },
  notice: { color: colors.primaryDark, fontSize: 13 },
  policy: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, maxHeight: 200 },
  policyTitle: { fontWeight: '700', color: colors.text, marginBottom: 4 },
  policyList: { maxHeight: 150 },
  policyLine: { color: colors.muted, fontSize: 13, marginBottom: 4 },
  acceptRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkbox: { width: 22, height: 22, borderWidth: 1, borderColor: colors.primary, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  checkboxOn: { backgroundColor: colors.primary },
  checkMark: { color: colors.white, fontWeight: '700' },
  acceptText: { color: colors.text, flexShrink: 1 },
  error: { color: colors.danger },
});
