import { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getAvailableSlots } from '../../../api/customer';
import type { AvailableResponse, Slot, SlotStatus } from '../../../api/types';
import { useI18n } from '../../../i18n/I18nProvider';
import type { TranslationKey } from '../../../i18n/translations';
import { dhakaDate, displayDate, formatBdt, timeRange } from '../../../lib/format';
import { errorMessage } from '../../../lib/http';
import { Button } from '../../../shared/components/Button';
import { Screen } from '../../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../shared/components/StateViews';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import type { Palette } from '../../../theme/tokens';
import { radius, shadow, spacing, typography } from '../../../theme/tokens';

import { useTheme, useThemedStyles } from '../../../theme/ThemeProvider';
const STATUS_LABEL: Partial<Record<SlotStatus, TranslationKey>> = {
  available: 'available',
  held: 'held',
  booked: 'booked',
  blocked: 'blocked',
  season_reserved: 'season',
};

export default function BrowseSlots() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useI18n();
  const [date, setDate] = useState(() => dhakaDate());
  const [data, setData] = useState<AvailableResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [availableOnly, setAvailableOnly] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError(null);
    try {
      setData(await getAvailableSlots(date));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [date]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const slots = (data?.slots ?? []).filter((slot) => !availableOnly || slot.status === 'available');

  return (
    <Screen onRefresh={() => load(true)}>
      <View style={styles.headingRow}>
        <View>
          <Text style={styles.heading}>{t('browseTitle')}</Text>
          <Text style={styles.headingSub}>{displayDate(date)}</Text>
        </View>
        <View style={styles.headingIcon}>
          <MaterialIcons name="sports-soccer" size={22} color={colors.primaryDark} />
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dates}>
        {Array.from({ length: 14 }, (_, index) => dhakaDate(index)).map((day) => {
          const active = day === date;
          return (
            <Pressable key={day} onPress={() => setDate(day)} style={[styles.dateChip, active && styles.dateChipActive]}>
              <Text style={[styles.dateDay, active && styles.dateTextActive]}>{weekday(day, t('today'), t('tomorrow'))}</Text>
              <Text style={[styles.dateNum, active && styles.dateTextActive]}>{dayNumber(day)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Pressable onPress={() => setAvailableOnly((value) => !value)} style={styles.filter}>
        <View style={[styles.checkbox, availableOnly && styles.checkboxOn]}>
          {availableOnly && <MaterialIcons name="check" size={13} color={colors.white} />}
        </View>
        <Text style={styles.filterText}>{t('available')} {t('only')}</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/customer/season' as never)}
        style={({ pressed }) => [styles.seasonCard, pressed && styles.pressed]}
      >
        <View style={[styles.seasonIcon, { backgroundColor: colors.primarySoft }]}>
          <MaterialIcons name="event-repeat" size={20} color={colors.primaryDark} />
        </View>
        <View style={styles.seasonCopy}>
          <Text style={styles.seasonTitle}>{t('seasonTitle')}</Text>
          <Text style={styles.seasonSub}>{t('requestSeason')}</Text>
        </View>
        <MaterialIcons name="chevron-right" size={20} color={colors.muted} />
      </Pressable>

      {loading && <LoadingView />}
      {!loading && error && <ErrorView message={error} onRetry={() => void load()} />}
      {!loading && !error && slots.length === 0 && <EmptyView message={t('noSlots')} />}

      {!loading && !error && slots.map((slot) => (
        <SlotCard key={slot.id} slot={slot} date={date} />
      ))}
    </Screen>
  );
}

function weekday(day: string, today: string, tomorrow: string): string {
  const offset = Math.round((new Date(`${day}T00:00:00Z`).getTime() - new Date(`${dhakaDate()}T00:00:00Z`).getTime()) / 86400000);
  if (offset === 0) return today;
  if (offset === 1) return tomorrow;
  return new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}

function dayNumber(day: string): string {
  return new Intl.DateTimeFormat('en', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}

function SlotCard({ slot, date }: { slot: Slot; date: string }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { t } = useI18n();
  const label = STATUS_LABEL[slot.status] ? t(STATUS_LABEL[slot.status] as TranslationKey) : slot.status;
  const available = slot.status === 'available';
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.timeWrap}>
          <View style={styles.timeIcon}>
            <MaterialIcons name="schedule" size={18} color={colors.primaryDark} />
          </View>
          <Text style={styles.time}>{timeRange(slot.start_time, slot.end_time)}</Text>
        </View>
        <StatusBadge status={slot.status} label={label} />
      </View>
      {!!slot.category_label && (
        <View style={styles.categoryRow}>
          <MaterialIcons name="category" size={15} color={colors.muted} />
          <Text style={styles.category}>{slot.category_label}</Text>
        </View>
      )}
      <View style={styles.priceRow}>
        <Text style={styles.price}>{formatBdt(slot.price)} <Text style={styles.per}>{t('perSlot')}</Text></Text>
        {available && (
          <Button
            title={t('bookNow')}
            onPress={() => router.push(`/customer/slot/${slot.id}?date=${date}` as never)}
          />
        )}
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: typography.title, fontWeight: '800', color: colors.text },
  headingSub: { fontSize: typography.body, color: colors.muted, marginTop: 2 },
  headingIcon: { width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  dates: { gap: spacing.sm, paddingVertical: spacing.sm },
  dateChip: {
    minWidth: 66,
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  dateChipActive: { backgroundColor: colors.primary, borderColor: colors.primary, ...shadow.sm },
  dateDay: { fontSize: typography.caption, color: colors.muted, fontWeight: '700' },
  dateNum: { fontSize: typography.body, color: colors.text, fontWeight: '800' },
  dateTextActive: { color: colors.white },
  filter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  checkbox: {
    width: 20, height: 20, borderRadius: 6,
    borderWidth: 1.5, borderColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.primary },
  filterText: { color: colors.text, fontWeight: '600' },
  seasonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadow.sm,
  },
  seasonIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  seasonCopy: { flex: 1, gap: 2 },
  seasonTitle: { fontSize: typography.bodyLarge, fontWeight: '800', color: colors.text },
  seasonSub: { fontSize: typography.body, color: colors.muted },
  pressed: { opacity: 0.8 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadow.md,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timeWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  timeIcon: { width: 34, height: 34, borderRadius: radius.sm, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  time: { fontSize: typography.bodyLarge, fontWeight: '800', color: colors.text },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  category: { fontSize: typography.body, color: colors.muted },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  price: { fontWeight: '800', fontSize: typography.bodyLarge, color: colors.primaryDark },
  per: { color: colors.muted, fontWeight: '400', fontSize: typography.body },
});
