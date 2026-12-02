import { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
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
import { colors, radius, spacing } from '../../../theme/tokens';

const STATUS_LABEL: Partial<Record<SlotStatus, TranslationKey>> = {
  available: 'available',
  held: 'held',
  booked: 'booked',
  blocked: 'blocked',
  season_reserved: 'season',
};

export default function BrowseSlots() {
  const { t } = useI18n();
  const [date, setDate] = useState(() => dhakaDate());
  const [data, setData] = useState<AvailableResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [availableOnly, setAvailableOnly] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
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
    <Screen>
      <Text style={styles.heading}>{t('browseTitle')}</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dates}>
        {Array.from({ length: 14 }, (_, index) => dhakaDate(index)).map((day) => (
          <Pressable
            key={day}
            onPress={() => setDate(day)}
            style={[styles.dateChip, day === date && styles.dateChipActive]}
          >
            <Text style={[styles.dateText, day === date && styles.dateTextActive]}>
              {indexLabel(day, t('today'), t('tomorrow'))}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <Pressable onPress={() => setAvailableOnly((value) => !value)} style={styles.filter}>
        <View style={[styles.checkbox, availableOnly && styles.checkboxOn]} />
        <Text style={styles.filterText}>{t('available')}</Text>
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

function indexLabel(day: string, today: string, tomorrow: string): string {
  const offset = Math.round((new Date(`${day}T00:00:00Z`).getTime() - new Date(`${dhakaDate()}T00:00:00Z`).getTime()) / 86400000);
  if (offset === 0) return today;
  if (offset === 1) return tomorrow;
  return displayDate(day);
}

function SlotCard({ slot, date }: { slot: Slot; date: string }) {
  const { t } = useI18n();
  const label = STATUS_LABEL[slot.status] ? t(STATUS_LABEL[slot.status] as TranslationKey) : slot.status;
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.time}>{timeRange(slot.start_time, slot.end_time)}</Text>
        <StatusBadge status={slot.status} label={label} />
      </View>
      {!!slot.category_label && <Text style={styles.category}>{slot.category_label}</Text>}
      <Text style={styles.price}>{formatBdt(slot.price)} <Text style={styles.per}>{t('perSlot')}</Text></Text>
      {slot.status === 'available' && (
        <Button
          title={t('bookNow')}
          onPress={() => router.push(`/customer/slot/${slot.id}?date=${date}` as never)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  dates: { gap: 8, paddingVertical: 4 },
  dateChip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  dateChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dateText: { color: colors.text, fontWeight: '600' },
  dateTextActive: { color: colors.white },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  checkbox: { width: 18, height: 18, borderRadius: 4, borderWidth: 1, borderColor: colors.primary },
  checkboxOn: { backgroundColor: colors.primary },
  filterText: { color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 8 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  time: { fontSize: 17, fontWeight: '700', color: colors.text },
  category: { color: colors.muted },
  price: { fontWeight: '700', color: colors.primaryDark },
  per: { color: colors.muted, fontWeight: '400' },
});
