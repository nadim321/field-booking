import { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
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
import type { Palette } from '../../../theme/tokens';
import { radius, shadow, spacing, typography } from '../../../theme/tokens';

import { useTheme, useThemedStyles } from '../../../theme/ThemeProvider';
export default function MyBookings() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { session } = useAuth();
  const { t } = useI18n();
  const [items, setItems] = useState<CustomerBookingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (session?.role !== 'customer') return;
    if (!quiet) setLoading(true);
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
    <Screen onRefresh={() => load(true)}>
      <View style={styles.headingRow}>
        <View>
          <Text style={styles.heading}>{t('myBookings')}</Text>
          <Text style={styles.headingSub}>{t('myBookingsSub')}</Text>
        </View>
        <View style={styles.headingIcon}>
          <MaterialIcons name="receipt-long" size={22} color={colors.primaryDark} />
        </View>
      </View>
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

const makeStyles = (colors: Palette) => StyleSheet.create({
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: typography.title, fontWeight: '800', color: colors.text },
  headingSub: { fontSize: typography.body, color: colors.muted, marginTop: 2 },
  headingIcon: { width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    ...shadow.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: typography.bodyLarge, fontWeight: '800', color: colors.text },
  meta: { fontSize: typography.body, color: colors.muted },
  amount: { fontWeight: '800', color: colors.primaryDark },
});
