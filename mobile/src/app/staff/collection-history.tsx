import { useCallback, useState } from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { getBookingCollectionHistory, reverseCollection } from '../../api/admin';
import { recordCollection } from '../../api/staff';
import { newUuid } from '../../api/uuid';
import type { CollectionHistory } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { displayDateTime, formatBdt } from '../../lib/format';
import { errorMessage } from '../../lib/http';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { Screen } from '../../shared/components/Screen';
import { ErrorView, LoadingView } from '../../shared/components/StateViews';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing } from '../../theme/tokens';

import { useThemedStyles } from '../../theme/ThemeProvider';
const METHODS = ['cash', 'bkash', 'nagad', 'bank_transfer'] as const;

export default function CollectionHistoryScreen() {
  const styles = useThemedStyles(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookingId = Number(id);
  const { session } = useAuth();
  const { t } = useI18n();
  const [data, setData] = useState<CollectionHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<'none' | 'record' | 'reverse'>('none');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<(typeof METHODS)[number]>('cash');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [reverseId, setReverseId] = useState(0);

  const load = useCallback(async () => {
    if (session?.role !== 'staff') return;
    try {
      setData(await getBookingCollectionHistory(session.token, bookingId));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [session, bookingId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function record() {
    if (session?.role !== 'staff') return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await recordCollection(session.token, bookingId, {
        amount: amount.trim(), method, reference: reference.trim() || undefined,
        note: note.trim() || undefined, request_key: newUuid(),
      });
      setNotice(t('saved'));
      setPanel('none');
      setAmount(''); setReference(''); setNote('');
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  async function reverse() {
    if (session?.role !== 'staff') return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await reverseCollection(session.token, reverseId, { reason: note.trim() || 'Correction', request_key: newUuid() });
      setNotice(t('saved'));
      setPanel('none');
      setNote('');
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  if (!data && !error) return <Screen><LoadingView /></Screen>;
  if (error && !data) return <Screen><ErrorView message={error} onRetry={() => void load()} /></Screen>;
  if (!data) return null;

  return (
    <Screen onRefresh={() => load()}>
      <Text style={styles.heading}>Booking #{bookingId} · {t('collections')}</Text>
      <View style={styles.card}>
        <View style={styles.row}><Text style={styles.label}>{t('status')}</Text><Text style={styles.value}>{data.status}</Text></View>
        <View style={styles.row}><Text style={styles.label}>{t('amount')}</Text><Text style={styles.value}>{formatBdt(data.price)}</Text></View>
        <View style={styles.row}><Text style={styles.label}>{t('amountPaid')}</Text><Text style={styles.value}>{formatBdt(data.received)}</Text></View>
        <View style={styles.row}><Text style={styles.label}>{t('balanceDue')}</Text><Text style={styles.value}>{formatBdt(data.outstanding)}</Text></View>
        {(data.review_required || data.advance_review) && (
          <Text style={styles.warning}>⚠ {data.review_required ? t('reviewRequired') : t('advanceReview')}</Text>
        )}
      </View>

      {!!notice && <Text style={styles.notice}>{notice}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}

      {data.status !== 'cancelled' && (
        <Button title={t('receivePayment')} variant="secondary" onPress={() => setPanel(panel === 'record' ? 'none' : 'record')} />
      )}

      {panel === 'record' && (
        <View style={styles.card}>
          <Field label={t('amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <Text style={styles.label}>{t('method')}</Text>
          <ScrollView horizontal contentContainerStyle={styles.methods}>
            {METHODS.map((item) => (
              <Button key={item} title={item} variant={method === item ? 'primary' : 'secondary'} onPress={() => setMethod(item)} />
            ))}
          </ScrollView>
          <Field label={t('reference')} value={reference} onChangeText={setReference} />
          <Field label={t('note')} value={note} onChangeText={setNote} />
          <Button title={t('submit')} onPress={record} loading={busy} disabled={!amount.trim()} />
        </View>
      )}

      {panel === 'reverse' && (
        <View style={styles.card}>
          <Field label={t('reason')} value={note} onChangeText={setNote} multiline />
          <Button title={t('reverseCollection')} variant="danger" onPress={reverse} loading={busy} disabled={!note.trim()} />
        </View>
      )}

      <Text style={styles.section}>{t('paymentHistory')}</Text>
      {data.entries.map((entry) => (
        <View key={entry.id} style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.value, entry.kind === 'reversal' && styles.negative]}>
              {entry.kind === 'reversal' ? '−' : ''}{formatBdt(entry.amount)}
            </Text>
            <Text style={styles.badge}>{entry.kind}</Text>
          </View>
          <Text style={styles.meta}>{entry.method} · {displayDateTime(entry.created_at)}</Text>
          {!!entry.reference && <Text style={styles.meta}>{entry.reference}</Text>}
          {!!entry.note && <Text style={styles.meta}>{entry.note}</Text>}
          {!!entry.can_reverse && (
            <Button
              title={t('reverseCollection')}
              variant="secondary"
              onPress={() => { setReverseId(entry.id); setNote(''); setPanel('reverse'); }}
            />
          )}
        </View>
      ))}
      {data.gateway_history.map((gateway) => (
        <View key={`gw-${gateway.id}`} style={styles.card}>
          <Text style={styles.value}>{formatBdt(gateway.amount)} · gateway</Text>
          <Text style={styles.meta}>{gateway.tran_id} · {gateway.status}</Text>
        </View>
      ))}
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 6, ...shadow.md},
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { color: colors.muted },
  value: { color: colors.text, fontWeight: '700' },
  meta: { color: colors.muted },
  badge: { color: colors.primary, fontWeight: '700', fontSize: 12 },
  negative: { color: colors.danger },
  warning: { color: colors.warning },
  notice: { color: colors.success },
  error: { color: colors.danger },
  section: { fontSize: 17, fontWeight: '800', color: colors.text, marginTop: 8 },
  methods: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
});
