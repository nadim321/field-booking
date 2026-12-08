import { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getAdminCalendar } from '../../api/admin';
import type { CalendarCell, CalendarResponse, CalendarStatus } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { dhakaDate, displayDate, shiftDate, weekStart } from '../../lib/format';
import { errorMessage } from '../../lib/http';
import { Button } from '../../shared/components/Button';
import { Screen } from '../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../shared/components/StateViews';
import type { Palette } from '../../theme/tokens';
import { radius } from '../../theme/tokens';

import { useTheme, useThemedStyles } from '../../theme/ThemeProvider';
const statusColors = (colors: Palette): Record<CalendarStatus, string> => ({
  available: colors.success,
  booked: colors.primaryDark,
  pending: colors.warning,
  held: colors.warning,
  season_reserved: colors.primary,
  blocked: colors.danger,
  inactive: colors.muted,
  past: colors.border,
});

export default function CalendarScreen() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();
  const [anchor, setAnchor] = useState(() => dhakaDate());
  const [data, setData] = useState<CalendarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const start = weekStart(anchor);
  const end = shiftDate(start, 6);

  const load = useCallback(async (quiet = false) => {
    if (session?.role !== 'staff') return;
    if (!quiet) setLoading(true);
    setError(null);
    try { setData(await getAdminCalendar(session.token, start, end)); }
    catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  }, [session, start, end]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (session?.role !== 'staff') return null;

  return (
    <Screen onRefresh={() => load(true)}>
      <Text style={styles.heading}>{t('calendar')}</Text>
      <View style={styles.row}>
        <Button title="‹" variant="secondary" onPress={() => setAnchor(shiftDate(anchor, -7))} />
        <Text style={styles.strong}>{displayDate(start)} – {displayDate(end)}</Text>
        <Button title="›" variant="secondary" onPress={() => setAnchor(shiftDate(anchor, 7))} />
      </View>
      <Button title={t('today')} variant="secondary" onPress={() => setAnchor(dhakaDate())} />

      {loading && <LoadingView />}
      {!loading && error && <ErrorView message={error} onRetry={() => void load()} />}
      {!loading && !error && data?.dates.length === 0 && <EmptyView message={t('noData')} />}

      {!loading && !error && data && (
        <View style={styles.grid}>
          {data.dates.map((date) => (
            <View key={date} style={styles.dayColumn}>
              <Text style={styles.dayHeader}>{displayDate(date).split(',')[0]}</Text>
              <Text style={styles.dayDate}>{date.slice(8)}</Text>
              {data.slots.map((slot) => {
                const cell = data.cells.find((c) => c.date === date && c.slot_id === slot.id);
                return (
                  <CalendarChip key={`${date}-${slot.id}`} cell={cell} label={slot.start_time.slice(0, 5)} onPress={() => {
                    if (cell?.booking) router.push(`/staff/booking/${cell.booking.id}` as never);
                  }} />
                );
              })}
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

function CalendarChip({ cell, label, onPress }: { cell: CalendarCell | undefined; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const STATUS_COLORS = statusColors(colors);
  if (!cell) return <View style={[styles.chip, styles.chipEmpty]}><Text style={styles.chipText}>{label}</Text></View>;
  return (
    <Pressable onPress={onPress} style={[styles.chip, { backgroundColor: STATUS_COLORS[cell.status] || colors.border }]}>
      <Text style={styles.chipText}>{label}</Text>
      {!!cell.booking?.team_name && <Text style={styles.chipSub} numberOfLines={1}>{cell.booking.team_name}</Text>}
    </Pressable>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  strong: { color: colors.text, fontWeight: '800' },
  grid: { flexDirection: 'row', gap: 4, alignItems: 'flex-start' },
  dayColumn: { flex: 1, gap: 4, alignItems: 'center' },
  dayHeader: { color: colors.muted, fontSize: 11 },
  dayDate: { color: colors.text, fontWeight: '800', marginBottom: 4 },
  chip: { width: '100%', borderRadius: radius.sm, paddingVertical: 6, alignItems: 'center' },
  chipEmpty: { backgroundColor: colors.border },
  chipText: { color: colors.white, fontWeight: '700', fontSize: 11 },
  chipSub: { color: colors.white, fontSize: 9 },
});
