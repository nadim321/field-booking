import { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getBookings } from '../../../api/staff';
import type { StaffBooking } from '../../../api/types';
import { useAuth } from '../../../auth/AuthProvider';
import { useI18n } from '../../../i18n/I18nProvider';
import { displayDate, formatBdt } from '../../../lib/format';
import { errorMessage } from '../../../lib/http';
import { Button } from '../../../shared/components/Button';
import { Field } from '../../../shared/components/Field';
import { Screen } from '../../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../shared/components/StateViews';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import type { Palette } from '../../../theme/tokens';
import { radius, shadow, spacing, typography } from '../../../theme/tokens';

import { useThemedStyles } from '../../../theme/ThemeProvider';
export default function StaffSearch() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [applied, setApplied] = useState('');
  const [items, setItems] = useState<StaffBooking[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (session?.role !== 'staff') return;
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const result = await getBookings(session.token, { q: applied || undefined, page_size: 50 });
      setItems(result.items);
      setTotal(result.total);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [session, applied]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <Screen onRefresh={() => load(true)}>
      <Text style={styles.heading}>{t('staffTitle')}</Text>
      <Field label={t('search')} value={query} onChangeText={setQuery} placeholder={t('searchPlaceholder')} />
      <Button title={t('search')} onPress={() => setApplied(query.trim())} loading={loading} />

      {!!total && <Text style={styles.total}>{total}</Text>}
      {loading && <LoadingView />}
      {!loading && error && <ErrorView message={error} onRetry={() => void load()} />}
      {!loading && !error && items?.length === 0 && <EmptyView message={t('noData')} />}
      {!loading && !error && items?.map((booking) => (
        <Pressable
          key={booking.id}
          onPress={() => router.push(`/staff/booking/${booking.id}` as never)}
          style={styles.card}
        >
          <View style={styles.row}>
            <Text style={styles.title}>#{booking.id} · {displayDate(booking.booking_date)}</Text>
            <StatusBadge status={booking.status} />
          </View>
          <Text style={styles.meta}>{booking.customer_name ?? '—'} · {booking.team_name ?? '—'}</Text>
          <Text style={styles.meta}>{booking.customer_phone ?? '—'}</Text>
          <View style={styles.row}>
            <StatusBadge status={booking.payment_status} />
            <Text style={styles.amount}>{formatBdt(booking.amount_paid)}</Text>
          </View>
        </Pressable>
      ))}
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: typography.title, fontWeight: '800', color: colors.text },
  total: { color: colors.muted },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, ...shadow.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  meta: { color: colors.muted },
  amount: { fontWeight: '800', color: colors.primaryDark },
});
