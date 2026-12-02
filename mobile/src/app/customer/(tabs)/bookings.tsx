import { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getMyBookings } from '../../../api/customer';
import type { CustomerBookingsResponse } from '../../../api/types';
import { useAuth } from '../../../auth/AuthProvider';
import { useI18n } from '../../../i18n/I18nProvider';
import { displayDate, formatBdt, timeRange } from '../../../lib/format';
import { errorMessage } from '../../../lib/http';
import { Screen } from '../../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../shared/components/StateViews';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { colors, radius, spacing } from '../../../theme/tokens';

export default function MyBookings() {
  const { session } = useAuth();
  const { t } = useI18n();
  const [items, setItems] = useState<CustomerBookingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (session?.role !== 'customer') return;
    setLoading(true);
    setError(null);
    try {
      setItems(await getMyBookings(session.token));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [session]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <Screen>
      <Text style={styles.heading}>{t('myBookings')}</Text>
      {loading && <LoadingView />}
      {!loading && error && <ErrorView message={error} onRetry={() => void load()} />}
      {!loading && !error && items?.bookings.length === 0 && items?.recurring_bookings.length === 0 && (
        <EmptyView message={t('noBookings')} />
      )}
      {!loading && !error && items?.recurring_bookings.map((season) => (
        <View key={`season-${season.id}`} style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.title}>{t('seasonTitle')} #{season.id}</Text>
            <StatusBadge status={season.status} />
          </View>
          <Text style={styles.meta}>{displayDate(season.start_date)} → {displayDate(season.end_date)}</Text>
        </View>
      ))}
      {!loading && !error && items?.bookings.map((booking) => (
        <Pressable
          key={booking.booking_id}
          onPress={() => router.push(`/customer/booking/${booking.booking_id}` as never)}
          style={styles.card}
        >
          <View style={styles.row}>
            <Text style={styles.title}>{displayDate(booking.booking_date)}</Text>
            <StatusBadge status={booking.status} />
          </View>
          {!!booking.start_time && !!booking.end_time && (
            <Text style={styles.meta}>{timeRange(booking.start_time, booking.end_time)}</Text>
          )}
          {!!booking.team_name && <Text style={styles.meta}>{booking.team_name}</Text>}
          <View style={styles.row}>
            <StatusBadge status={booking.payment_status} />
            <Text style={styles.amount}>{formatBdt(booking.amount_paid)}</Text>
          </View>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  meta: { color: colors.muted },
  amount: { fontWeight: '700', color: colors.primaryDark },
});
