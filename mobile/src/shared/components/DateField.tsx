import { useState } from 'react';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../../i18n/I18nProvider';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing, typography } from '../../theme/tokens';

import { useTheme, useThemedStyles } from '../../theme/ThemeProvider';

type Props = {
  label: string;
  /** Date in YYYY-MM-DD format. */
  value: string;
  onChange: (value: string) => void;
  /** Inclusive lower bound in YYYY-MM-DD format. */
  minimumDate?: string;
  /** Inclusive upper bound in YYYY-MM-DD format. */
  maximumDate?: string;
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function toYMD(date: Date): string {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

function fromYMD(value: string): Date | null {
  if (!DATE_PATTERN.test(value)) return null;
  const parts = value.split('-').map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** One month of day cells, padded with nulls so each row has 7 entries. */
function monthCells(viewDate: Date): (Date | null)[] {
  const year = viewDate.getUTCFullYear();
  const month = viewDate.getUTCMonth();
  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (Date | null)[] = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(Date.UTC(year, month, day)));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/**
 * Text field that opens a calendar on press. Pure React Native so it works in
 * Expo Go and on web without a native module or dev-client rebuild.
 */
export function DateField({ label, value, onChange, minimumDate, maximumDate }: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [visible, setVisible] = useState(false);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setVisible(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <Text style={styles.label}>{label}</Text>
        <View style={styles.valueRow}>
          <Text style={DATE_PATTERN.test(value) ? styles.value : styles.placeholder}>
            {DATE_PATTERN.test(value) ? value : 'YYYY-MM-DD'}
          </Text>
          <MaterialIcons name="calendar-today" size={20} color={colors.primary} />
        </View>
      </Pressable>

      {visible && (
        <CalendarModal
          value={value}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onSelect={(next) => { onChange(next); setVisible(false); }}
          onClose={() => setVisible(false)}
        />
      )}
    </>
  );
}

function CalendarModal({
  value,
  minimumDate,
  maximumDate,
  onSelect,
  onClose,
}: {
  value: string;
  minimumDate?: string;
  maximumDate?: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { language } = useI18n();

  const selected = fromYMD(value);
  // The modal is mounted fresh on every open, so initializing from the prop
  // here avoids any state synchronization effects.
  const [viewDate, setViewDate] = useState<Date>(selected ?? fromYMD(minimumDate ?? '') ?? new Date());

  const locale = language === 'bn' ? 'bn-BD' : 'en-US';
  const monthTitle = new Intl.DateTimeFormat(locale, {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(viewDate);
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, {
      weekday: 'short', timeZone: 'UTC',
    }).format(new Date(Date.UTC(2024, 0, 7 + index))), // 2024-01-07 is a Sunday
  );

  function shiftMonth(delta: number) {
    setViewDate((current) => new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + delta, 1)));
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{monthTitle}</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8}>
              <MaterialIcons name="close" size={22} color={colors.muted} />
            </Pressable>
          </View>

          <View style={styles.monthNav}>
            <Pressable accessibilityRole="button" onPress={() => shiftMonth(-1)} style={styles.navButton}>
              <MaterialIcons name="chevron-left" size={22} color={colors.primaryDark} />
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => shiftMonth(1)} style={styles.navButton}>
              <MaterialIcons name="chevron-right" size={22} color={colors.primaryDark} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {weekdays.map((day, index) => (
              <Text key={index} style={styles.weekday}>{day}</Text>
            ))}
          </View>

          <View style={styles.dayGrid}>
            {monthCells(viewDate).map((date, index) => {
              if (!date) return <View key={index} style={styles.dayCell} />;
              const ymd = toYMD(date);
              const isSelected = ymd === value;
              const isDisabled = (!!minimumDate && ymd < minimumDate) || (!!maximumDate && ymd > maximumDate);
              return (
                <Pressable
                  key={index}
                  accessibilityRole="button"
                  disabled={isDisabled}
                  onPress={() => onSelect(ymd)}
                  style={({ pressed }) => [
                    styles.dayCell,
                    isSelected && styles.daySelected,
                    !isSelected && pressed && styles.dayPressed,
                  ]}
                >
                  <Text style={[
                    styles.dayText,
                    isSelected && styles.dayTextSelected,
                    isDisabled && styles.dayTextDisabled,
                  ]}>
                    {date.getUTCDate()}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  trigger: {
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 50,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.75 },
  label: { fontSize: typography.body, fontWeight: '700', color: colors.text },
  valueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { fontSize: typography.bodyLarge, color: colors.text },
  placeholder: { fontSize: typography.bodyLarge, color: colors.muted },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    ...shadow.lg,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: typography.subtitle, fontWeight: '800', color: colors.text },
  monthNav: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -spacing.sm },
  navButton: { padding: spacing.xs },
  weekRow: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: typography.caption, fontWeight: '700', color: colors.muted },
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  daySelected: { backgroundColor: colors.primary },
  dayPressed: { backgroundColor: colors.primarySoft },
  dayText: { fontSize: typography.body, color: colors.text },
  dayTextSelected: { color: colors.white, fontWeight: '800' },
  dayTextDisabled: { color: colors.muted, opacity: 0.35 },
});
