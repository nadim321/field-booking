import { useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { createSeasonBooking, getAvailableSlots } from '../../api/customer';
import type { Slot } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { dhakaDate, formatBdt, timeRange } from '../../lib/format';
import { errorMessage } from '../../lib/http';
import { Button } from '../../shared/components/Button';
import { DateField } from '../../shared/components/DateField';
import { Field } from '../../shared/components/Field';
import { Screen } from '../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../shared/components/StateViews';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing, typography } from '../../theme/tokens';

import { useThemedStyles } from '../../theme/ThemeProvider';

/** Client-side mirror of the backend's MAX_RECURRING_RANGE_MONTHS. */
const MAX_RANGE_MONTHS = 3;

/** Add N months to a YYYY-MM-DD date in UTC, matching the web season page. */
function maxEndDateFor(startDate: string): string {
  const parts = startDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((value) => !Number.isFinite(value))) return '';
  const [year, month, day] = parts;
  const max = new Date(Date.UTC(year, month - 1, day));
  max.setUTCMonth(max.getUTCMonth() + MAX_RANGE_MONTHS);
  return max.toISOString().slice(0, 10);
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export default function SeasonBooking() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();

  const [startDate, setStartDate] = useState(dhakaDate(1));
  const [endDate, setEndDate] = useState(dhakaDate(29));
  const [slots, setSlots] = useState<Slot[]>([]);
  // The first catalog fetch happens on mount, so start in the loading state.
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState(session?.role === 'customer' ? session.customer.phone : '');
  const [email, setEmail] = useState('');
  const [team, setTeam] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const maxEnd = useMemo(() => maxEndDateFor(startDate), [startDate]);

  // Reset dependent state in the event handler (not in an effect) so the
  // selection can never point at a slot from a previous start date.
  function handleStartDateChange(value: string) {
    setStartDate(value);
    setSelectedSlotId(null);
    setSlots([]);
    setSlotsError(null);
    setError(null);
    setLoadingSlots(DATE_PATTERN.test(value));
  }

  function retrySlots() {
    setSlotsError(null);
    setLoadingSlots(true);
    setReloadNonce((value) => value + 1);
  }

  // Load the slot catalog for the chosen start date. We reuse the public
  // availability endpoint — the same one the web season page uses — so the
  // times and prices match the selected weekday. Only active templates are
  // offered; the backend still re-checks availability at submit time.
  useEffect(() => {
    if (!DATE_PATTERN.test(startDate)) return;
    let active = true;
    getAvailableSlots(startDate)
      .then((result) => {
        if (!active) return;
        setSlots((result.slots || []).filter((slot) => slot.is_active !== 0));
      })
      .catch((err) => {
        if (!active) return;
        setSlotsError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => { active = false; };
  }, [startDate, reloadNonce]);

  async function submit() {
    if (session?.role !== 'customer') return;
    setError(null);

    if (!DATE_PATTERN.test(startDate) || !DATE_PATTERN.test(endDate) || selectedSlotId === null || !name.trim() || !phone.trim()) {
      setError(t('fillAllFields'));
      return;
    }
    if (endDate <= startDate) {
      setError(t('endAfterStart'));
      return;
    }
    if (maxEnd && endDate > maxEnd) {
      setError(t('seasonMaxMonths'));
      return;
    }

    setBusy(true);
    try {
      await createSeasonBooking(session.token, {
        slot_id: selectedSlotId,
        start_date: startDate,
        end_date: endDate,
        customer_name: name.trim(),
        customer_phone: phone.trim(),
        customer_email: email.trim() || undefined,
        team_name: team.trim() || undefined,
      });
      setDone(true);
    } catch (err) {
      const serverMessage = errorMessage(err);
      if (serverMessage.startsWith('Season booking range cannot exceed')) {
        setError(t('seasonMaxMonths'));
      } else if (serverMessage === 'Selected slot is not active or does not exist') {
        setError(t('slotNoLongerAvailable'));
      } else {
        setError(serverMessage || t('seasonRequestFailed'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text style={styles.heading}>{t('seasonTitle')}</Text>
      <Text style={styles.notice}>{t('seasonNotice')}</Text>

      <DateField
        label={t('startDate')}
        value={startDate}
        onChange={handleStartDateChange}
        minimumDate={dhakaDate(0)}
      />
      <DateField
        label={t('endDate')}
        value={endDate}
        onChange={setEndDate}
        minimumDate={startDate}
        maximumDate={maxEnd || undefined}
      />

      <View style={styles.pickerHead}>
        <Text style={styles.sectionTitle}>{t('selectSeasonSlot')}</Text>
        <Text style={styles.sectionHint}>{t('seasonSlotHint')}</Text>
      </View>

      {loadingSlots && <LoadingView />}
      {!loadingSlots && slotsError && (
        <ErrorView message={slotsError} onRetry={retrySlots} />
      )}
      {!loadingSlots && !slotsError && slots.length === 0 && (
        <EmptyView message={t('noSeasonSlots')} />
      )}
      {!loadingSlots && !slotsError && slots.length > 0 && (
        <View style={styles.slotGrid}>
          {slots.map((slot) => {
            const selected = slot.id === selectedSlotId;
            return (
              <Pressable
                key={slot.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => { setSelectedSlotId(slot.id); setError(null); }}
                style={({ pressed }) => [
                  styles.slotCard,
                  selected && styles.slotCardSelected,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.slotTime, selected && styles.slotTextSelected]}>
                  {timeRange(slot.start_time, slot.end_time)}
                </Text>
                <Text style={[styles.slotPrice, selected && styles.slotTextSelected]}>
                  {formatBdt(slot.price)}
                </Text>
                {!!slot.category_label && (
                  <Text style={[styles.slotCategory, selected && styles.slotTextSelected]}>
                    {slot.category_label}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      )}

      <Field label={t('customerName')} value={name} onChangeText={setName} />
      <Field label={t('phoneLabel')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field label={t('email')} value={email} onChangeText={setEmail} keyboardType="email-address" />
      <Field label={t('teamName')} value={team} onChangeText={setTeam} />

      {error && <Text style={styles.error}>{error}</Text>}
      {done && <Text style={styles.done}>{t('seasonRequestDone')}</Text>}
      <Button
        title={t('requestSeason')}
        onPress={() => void submit()}
        loading={busy}
        disabled={busy || done || selectedSlotId === null || !name.trim() || !phone.trim()}
      />
      <Button title={t('back')} variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  notice: { color: colors.muted },
  pickerHead: { gap: 2, marginTop: spacing.sm },
  sectionTitle: { fontSize: typography.bodyLarge, fontWeight: '800', color: colors.text },
  sectionHint: { fontSize: typography.body, color: colors.muted },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  slotCard: {
    width: '48%',
    minHeight: 72,
    justifyContent: 'center',
    gap: 2,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadow.sm,
  },
  slotCardSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  slotTime: { fontSize: typography.bodyLarge, fontWeight: '700', color: colors.text },
  slotPrice: { fontSize: typography.body, fontWeight: '700', color: colors.primaryDark },
  slotCategory: { fontSize: typography.caption, color: colors.muted },
  slotTextSelected: { color: colors.primaryDark },
  pressed: { opacity: 0.75 },
  error: { color: colors.danger },
  done: { color: colors.primaryDark, fontWeight: '700' },
});
