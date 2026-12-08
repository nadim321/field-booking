import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { getBookingResult, bookingPdfUrl, requestCancellation, initiatePayment } from '../../../api/customer';
import type { BookingResult } from '../../../api/types';
import { useAuth } from '../../../auth/AuthProvider';
import { useI18n } from '../../../i18n/I18nProvider';
import { displayDate, formatBdt, timeRange } from '../../../lib/format';
import { errorMessage } from '../../../lib/http';
import { Button } from '../../../shared/components/Button';
import { Field } from '../../../shared/components/Field';
import { Screen } from '../../../shared/components/Screen';
import { ErrorView, LoadingView } from '../../../shared/components/StateViews';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import type { Palette } from '../../../theme/tokens';
import { radius, shadow, spacing } from '../../../theme/tokens';

import { useThemedStyles } from '../../../theme/ThemeProvider';
const MAX_POLLS = 8;

export default function BookingResultScreen() {
  const styles = useThemedStyles(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const { t } = useI18n();
  const [result, setResult] = useState<BookingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [polls, setPolls] = useState(0);
  const [showCancel, setShowCancel] = useState(false);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      setResult(await getBookingResult(id));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [id]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  // Bounded polling for delayed gateway callbacks (same idea as the web app).
  useEffect(() => {
    if (!result || polls >= MAX_POLLS || result.payment_attempt?.state !== 'pending') return;
    const timer = setTimeout(() => {
      void load();
      setPolls((value) => value + 1);
    }, 3000);
    return () => clearTimeout(timer);
  }, [result, polls, load]);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const sessionData = await initiatePayment(Number(id));
      router.push(`/customer/payment/${id}?url=${encodeURIComponent(sessionData.gateway_page_url)}` as never);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function cancelRequest() {
    if (session?.role !== 'customer') return;
    setBusy(true);
    try {
      await requestCancellation(session.token, Number(id), reason.trim());
      setShowCancel(false);
      setReason('');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!result && !error) return <Screen><LoadingView /></Screen>;
  if (error && !result) return <Screen><ErrorView message={error} onRetry={() => void load()} /></Screen>;
  if (!result) return null;

  const verified = !!result.payment_attempt?.verified_payment;

  return (
    <Screen onRefresh={() => load()}>
      <Text style={styles.heading}>{t('resultTitle')} #{result.booking_id}</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.strong}>{displayDate(result.booking_date)}</Text>
          <StatusBadge status={result.status} />
        </View>
        <Text style={styles.meta}>{timeRange(result.start_time, result.end_time)}</Text>
        <Row label={t('status')} value={result.status.replace(/_/g, ' ')} />
        <Row label={t('paymentStatus')} value={result.payment_status.replace(/_/g, ' ')} />
        <Row label={t('amountPaid')} value={formatBdt(result.amount_paid)} />
        {Number(result.balance_due) > 0 && <Row label={t('balanceDue')} value={formatBdt(result.balance_due)} />}
        {Number(result.refund_amount ?? 0) > 0 && <Row label={t('refund')} value={formatBdt(result.refund_amount)} />}
      </View>

      {verified && <Text style={styles.verified}>{t('verifiedPayment')}</Text>}
      {result.payment_attempt?.state === 'pending' && <Text style={styles.pending}>{t('verifyingPayment')}</Text>}
      {error && <Text style={styles.error}>{error}</Text>}

      {Number(result.balance_due) > 0 && result.status !== 'cancelled' && (
        <Button title={t('payNow')} onPress={pay} loading={busy} />
      )}

      <Button
        title={t('downloadPdf')}
        variant="secondary"
        onPress={() => void bookingPdfUrl(result.booking_id).then(url => Linking.openURL(url))}
      />

      {!showCancel && result.status !== 'cancelled' && (
        <Button title={t('requestCancel')} variant="secondary" onPress={() => setShowCancel(true)} />
      )}
      {showCancel && (
        <View style={styles.card}>
          <Field label={t('cancelReason')} value={reason} onChangeText={setReason} multiline />
          <Button title={t('submit')} onPress={cancelRequest} loading={busy} disabled={!reason.trim()} />
          <Button title={t('cancel')} variant="secondary" onPress={() => setShowCancel(false)} />
        </View>
      )}
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 8, ...shadow.md},
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  strong: { fontSize: 17, fontWeight: '700', color: colors.text },
  meta: { color: colors.muted },
  label: { color: colors.muted },
  value: { color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  verified: { color: colors.primaryDark, fontWeight: '700' },
  pending: { color: colors.warning },
  error: { color: colors.danger },
});
