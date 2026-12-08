import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { getCancellationRequests, getDailySummary, closeDay, reviewCancellationRequest } from '../../../api/staff';
import type { CancellationRequest, DailySummary } from '../../../api/types';
import { useAuth } from '../../../auth/AuthProvider';
import { isManagerRole } from '../../../auth/session';
import { useI18n } from '../../../i18n/I18nProvider';
import { dhakaDate, formatBdt } from '../../../lib/format';
import { errorMessage } from '../../../lib/http';
import { Button } from '../../../shared/components/Button';
import { Field } from '../../../shared/components/Field';
import { Screen } from '../../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../shared/components/StateViews';
import type { Palette } from '../../../theme/tokens';
import { radius, shadow, spacing, typography } from '../../../theme/tokens';

import { useThemedStyles } from '../../../theme/ThemeProvider';
type RequestItem = CancellationRequest & { id: number; booking_id: number; status: string };

export default function StaffOperations() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [countedCash, setCountedCash] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const manager = session?.role === 'staff' && isManagerRole(session.staff.role);

  const load = useCallback(async (quiet = false) => {
    if (session?.role !== 'staff' || !manager) { setLoading(false); return; }
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const [daily, pending] = await Promise.all([
        getDailySummary(session.token),
        getCancellationRequests(session.token).catch(() => [] as RequestItem[]),
      ]);
      setSummary(daily);
      setRequests(pending.filter((item) => item.status === 'pending'));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [session, manager]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function submitClosing() {
    if (session?.role !== 'staff') return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await closeDay(session.token, dhakaDate(), countedCash.trim(), note.trim() || undefined);
      setMessage(t('saved'));
      setCountedCash('');
      setNote('');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function review(id: number, approve: boolean) {
    if (session?.role !== 'staff') return;
    setBusy(true);
    try {
      await reviewCancellationRequest(session.token, id, approve);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!manager) return <Screen><EmptyView message={t('managerOnly')} /></Screen>;

  return (
    <Screen onRefresh={() => load(true)}>
      <Text style={styles.heading}>{t('operations')}</Text>
      {loading && <LoadingView />}
      {!loading && error && <ErrorView message={error} onRetry={() => void load()} />}

      {!loading && summary && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('closing')} · {dhakaDate()}</Text>
          <ScrollView>
            {Object.entries(summary).map(([key, value]) => (
              <View key={key} style={styles.row}>
                <Text style={styles.label}>{key.replace(/_/g, ' ')}</Text>
                <Text style={styles.value}>{typeof value === 'number' ? formatBdt(value) : String(value ?? '—')}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      <View style={styles.card}>
        <Field label={t('countedCash')} value={countedCash} onChangeText={setCountedCash} keyboardType="decimal-pad" />
        <Field label={t('note')} value={note} onChangeText={setNote} multiline />
        <Button title={t('closeDay')} onPress={submitClosing} loading={busy} disabled={!countedCash.trim()} />
        {message && <Text style={styles.success}>{message}</Text>}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('cancellationRequestsTitle')}</Text>
        {requests.length === 0 && <EmptyView message={t('noData')} />}
        {requests.map((item) => (
          <View key={item.id} style={styles.requestRow}>
            <Text style={styles.value}>#{item.booking_id}</Text>
            <View style={styles.actions}>
              <Button title={t('approveRequest')} onPress={() => void review(item.id, true)} disabled={busy} />
              <Button title={t('rejectRequest')} variant="danger" onPress={() => void review(item.id, false)} disabled={busy} />
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: typography.title, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, maxHeight: 340, ...shadow.md },
  cardTitle: { fontWeight: '700', color: colors.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 2 },
  label: { color: colors.muted, flexShrink: 1 },
  value: { color: colors.text, fontWeight: '600' },
  requestRow: { gap: 6, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border },
  actions: { flexDirection: 'row', gap: 8 },
  success: { color: colors.primaryDark, fontWeight: '700' },
});
