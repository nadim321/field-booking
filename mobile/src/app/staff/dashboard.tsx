import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { getAdminRecurringBookings, getAdminStats } from '../../api/admin';
import type { AdminStats, RecurringAdminBooking } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { displayDate, formatBdt } from '../../lib/format';
import { errorMessage } from '../../lib/http';
import { Screen } from '../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../shared/components/StateViews';
import { StatusBadge } from '../../shared/components/StatusBadge';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing } from '../../theme/tokens';

import { useThemedStyles } from '../../theme/ThemeProvider';
export default function StaffDashboardScreen() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [seasons, setSeasons] = useState<RecurringAdminBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (session?.role !== 'staff') return;
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const [summary, recurring] = await Promise.all([
        getAdminStats(session.token),
        getAdminRecurringBookings(session.token).catch(() => [] as RecurringAdminBooking[]),
      ]);
      setStats(summary);
      setSeasons(recurring);
    } catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  }, [session]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (session?.role !== 'staff') return null;

  return (
    <Screen onRefresh={() => load(true)}>
      <Text style={styles.heading}>{t('dashboard')}</Text>
      {loading && <LoadingView />}
      {!loading && error && <ErrorView message={error} onRetry={() => void load()} />}

      {!loading && stats && (
        <>
          <View style={styles.card}>
            <Text style={styles.section}>{t('bookings')}</Text>
            <View style={styles.row}>
              <StatChip label={t('all')} value={stats.bookings?.total} />
              <StatChip label={t('pending')} value={stats.bookings?.pending} />
              <StatChip label={t('approved')} value={stats.bookings?.approved} />
              <StatChip label={t('cancelBooking')} value={stats.bookings?.cancelled} />
            </View>
          </View>
          <View style={styles.card}>
            <Text style={styles.section}>{t('revenue')}</Text>
            <Info label={t('received')} value={formatBdt(stats.revenue?.received_amount)} />
            <Info label={t('approvedOutstanding')} value={formatBdt(stats.revenue?.approved_outstanding)} />
            <Info label={t('pendingOutstanding')} value={formatBdt(stats.revenue?.pending_outstanding)} />
            <Info label={t('netReceived')} value={formatBdt(stats.revenue?.net_received)} />
            <Info label={t('refunded')} value={formatBdt(stats.revenue?.refunded_amount)} />
          </View>
          {!!stats.popular_slots?.length && (
            <View style={styles.card}>
              <Text style={styles.section}>{t('popularSlots')}</Text>
              {stats.popular_slots.slice(0, 5).map((slot, index) => (
                <View key={index} style={styles.row}>
                  <Text style={styles.meta}>{slot.start_time} – {slot.end_time}</Text>
                  <Text style={styles.strong}>{slot.booking_count}</Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}

      <Text style={styles.section}>{t('seasonRequests')}</Text>
      {seasons.length === 0 && <EmptyView message={t('noData')} />}
      {seasons.map((season) => (
        <View key={season.id} style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.strong}>Season #{season.id} · {season.team_name || season.customer_name || '—'}</Text>
            <StatusBadge status={season.status} />
          </View>
          <Text style={styles.meta}>{displayDate(season.start_date)} → {displayDate(season.end_date)}</Text>
          {!!season.customer_phone && <Text style={styles.meta}>{season.customer_phone}</Text>}
        </View>
      ))}
    </Screen>
  );
}

function StatChip({ label, value }: { label: string; value?: number }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value ?? 0}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.row}>
      <Text style={styles.meta}>{label}</Text>
      <Text style={styles.strong}>{value}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 8, ...shadow.md},
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  section: { fontSize: 17, fontWeight: '800', color: colors.text },
  strong: { color: colors.text, fontWeight: '800' },
  meta: { color: colors.muted },
  stat: { flex: 1, alignItems: 'center', backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: spacing.sm },
  statValue: { color: colors.primaryDark, fontSize: 20, fontWeight: '800' },
  statLabel: { color: colors.primaryDark, fontSize: 11 },
});
