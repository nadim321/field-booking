import { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getCollectionReport } from '../../api/admin';
import type { CollectionEntry, CollectionReport } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { dhakaDate, displayDateTime, formatBdt } from '../../lib/format';
import { errorMessage } from '../../lib/http';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { Screen } from '../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../shared/components/StateViews';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing } from '../../theme/tokens';

import { useThemedStyles } from '../../theme/ThemeProvider';
export default function CollectionsScreen() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();
  const [start, setStart] = useState(() => dhakaDate());
  const [end, setEnd] = useState(() => dhakaDate());
  const [data, setData] = useState<CollectionReport | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (session?.role !== 'staff') return;
    if (!quiet) setLoading(true);
    setError(null);
    try {
      setData(await getCollectionReport(session.token, { start, end, page }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [session, start, end, page]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (session?.role !== 'staff') return null;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <Screen onRefresh={() => load(true)}>
      <Text style={styles.heading}>{t('collections')}</Text>

      <View style={styles.card}>
        <Field label={`${t('startDate')} (YYYY-MM-DD)`} value={start} onChangeText={(v) => { setStart(v.trim()); setPage(1); }} placeholder="2026-01-01" />
        <Field label={`${t('endDate')} (YYYY-MM-DD)`} value={end} onChangeText={(v) => { setEnd(v.trim()); setPage(1); }} placeholder="2026-12-31" />
        <View style={styles.row}>
          <Button title={t('today')} variant="secondary" onPress={() => { setStart(dhakaDate()); setEnd(dhakaDate()); setPage(1); }} />
          <Button title={t('thisMonth')} variant="secondary" onPress={() => { setStart(`${dhakaDate().slice(0, 7)}-01`); setEnd(dhakaDate()); setPage(1); }} />
          <Button title={t('refresh')} onPress={() => void load()} />
        </View>
      </View>

      {loading && <LoadingView />}
      {!loading && error && <ErrorView message={error} onRetry={() => void load()} />}
      {!loading && !error && data?.items.length === 0 && <EmptyView message={t('noData')} />}

      {!loading && !error && data && (
        <>
          <View style={styles.card}>
            <Text style={styles.label}>{t('total')} · {data.total}</Text>
            <View style={styles.row}>
              <Text style={styles.meta}>{t('gross')}: {formatBdt(data.summary?.gross)}</Text>
              <Text style={styles.meta}>{t('corrections')}: {formatBdt(data.summary?.corrections)}</Text>
            </View>
            <Text style={styles.strong}>{t('net')}: {formatBdt(data.summary?.net)}</Text>
            <Text style={styles.meta}>{t('refunded')}: {formatBdt(data.refunded_amount)}</Text>
          </View>

          {data.items.map((entry) => (
            <CollectionRow key={entry.id} entry={entry} onBooking={() => router.push(`/staff/booking/${entry.booking_id}` as never)} />
          ))}

          {pages > 1 && (
            <View style={styles.row}>
              <Button title="‹" variant="secondary" disabled={page <= 1} onPress={() => setPage((p) => p - 1)} />
              <Text style={styles.strong}>{page} / {pages}</Text>
              <Button title="›" variant="secondary" disabled={page >= pages} onPress={() => setPage((p) => p + 1)} />
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

function CollectionRow({ entry, onBooking }: { entry: CollectionEntry; onBooking: () => void }) {
  const styles = useThemedStyles(makeStyles);
  const negative = entry.kind === 'reversal';
  return (
    <Pressable onPress={onBooking} style={styles.card}>
      <View style={styles.row}>
        <Text style={[styles.strong, negative && styles.negative]}>{negative ? '−' : ''}{formatBdt(entry.amount)}</Text>
        <Text style={styles.badge}>{entry.kind}</Text>
      </View>
      <Text style={styles.meta}>Booking #{entry.booking_id} · {entry.method}</Text>
      <Text style={styles.meta}>{displayDateTime(entry.created_at)}</Text>
      {!!entry.reference && <Text style={styles.meta}>Ref: {entry.reference}</Text>}
      {!!entry.actor_name && <Text style={styles.meta}>{entry.actor_name}</Text>}
      {!!entry.note && <Text style={styles.meta}>{entry.note}</Text>}
    </Pressable>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 6, ...shadow.md},
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  field: { flex: 1, gap: 2 },
  label: { color: colors.muted, fontWeight: '600' },
  value: { color: colors.text, fontWeight: '700' },
  strong: { color: colors.text, fontWeight: '800', fontSize: 16 },
  negative: { color: colors.danger },
  meta: { color: colors.muted },
  badge: { color: colors.primary, fontWeight: '700', fontSize: 12 },
});
