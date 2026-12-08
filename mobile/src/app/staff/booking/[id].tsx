import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { getBookingResult } from '../../../api/customer';
import { cancelBooking, recordCollection, updateBookingStatus } from '../../../api/staff';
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
const METHODS = ['cash', 'bkash', 'nagad', 'bank_transfer'] as const;

export default function StaffBookingDetail() {
  const styles = useThemedStyles(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const { t } = useI18n();
  const [result, setResult] = useState<BookingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<'none' | 'cancel' | 'payment'>('none');
  const [reason, setReason] = useState('');
  const [source, setSource] = useState<'customer' | 'venue'>('venue');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<(typeof METHODS)[number]>('cash');
  const [reference, setReference] = useState('');

  const load = useCallback(async () => {
    try {
      setResult(await getBookingResult(id));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [id]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function approve() {
    if (session?.role !== 'staff') return;
    setBusy(true);
    try {
      await updateBookingStatus(session.token, Number(id), 'approved');
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  async function cancel() {
    if (session?.role !== 'staff') return;
    setBusy(true);
    try {
      await cancelBooking(session.token, Number(id), source, reason.trim());
      setPanel('none');
      setReason('');
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  async function receivePayment() {
    if (session?.role !== 'staff') return;
    setBusy(true);
    try {
      await recordCollection(session.token, Number(id), {
        amount: amount.trim(),
        method,
        reference: reference.trim() || undefined,
      });
      setPanel('none');
      setAmount('');
      setReference('');
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  if (!result && !error) return <Screen><LoadingView /></Screen>;
  if (error && !result) return <Screen><ErrorView message={error} onRetry={() => void load()} /></Screen>;
  if (!result) return null;

  return (
    <Screen onRefresh={() => load()}>
      <Text style={styles.heading}>Booking #{result.booking_id}</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.strong}>{displayDate(result.booking_date)}</Text>
          <StatusBadge status={result.status} />
        </View>
        <Text style={styles.meta}>{timeRange(result.start_time, result.end_time)}</Text>
        <Text style={styles.meta}>{t('amountPaid')}: {formatBdt(result.amount_paid)}</Text>
        <StatusBadge status={result.payment_status} />
      </View>

      {error && <Text style={styles.error}>{error}</Text>}

      {result.status === 'pending' && (
        <Button title={t('approve')} onPress={approve} loading={busy} />
      )}

      <Button title={t('collectionHistory')} variant="secondary" onPress={() => router.push(`/staff/collection-history?id=${result.booking_id}` as never)} />

      {result.status !== 'cancelled' && (
        <>
          <Button title={t('receivePayment')} variant="secondary" onPress={() => setPanel(panel === 'payment' ? 'none' : 'payment')} />
          <Button title={t('cancelBooking')} variant="danger" onPress={() => setPanel(panel === 'cancel' ? 'none' : 'cancel')} />
        </>
      )}

      {panel === 'payment' && (
        <View style={styles.card}>
          <Field label={t('amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <Text style={styles.label}>{t('method')}</Text>
          <ScrollView horizontal contentContainerStyle={styles.methods}>
            {METHODS.map((item) => (
              <Button key={item} title={item} variant={method === item ? 'primary' : 'secondary'} onPress={() => setMethod(item)} />
            ))}
          </ScrollView>
          <Field label={t('reference')} value={reference} onChangeText={setReference} />
          <Button title={t('submit')} onPress={receivePayment} loading={busy} disabled={!amount.trim()} />
        </View>
      )}

      {panel === 'cancel' && (
        <View style={styles.card}>
          <Text style={styles.label}>{t('cancelSource')}</Text>
          <View style={styles.methods}>
            <Button title={t('venue')} variant={source === 'venue' ? 'primary' : 'secondary'} onPress={() => setSource('venue')} />
            <Button title={t('customer')} variant={source === 'customer' ? 'primary' : 'secondary'} onPress={() => setSource('customer')} />
          </View>
          <Field label={t('reason')} value={reason} onChangeText={setReason} multiline />
          <Button title={t('cancelBooking')} variant="danger" onPress={cancel} loading={busy} disabled={!reason.trim()} />
        </View>
      )}
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 8, ...shadow.md},
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  strong: { fontSize: 17, fontWeight: '700', color: colors.text },
  meta: { color: colors.muted },
  label: { color: colors.muted, fontWeight: '600' },
  methods: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  error: { color: colors.danger },
});
