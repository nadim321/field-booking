import { StyleSheet, Text, View } from 'react-native';
import type { Palette } from '../../theme/tokens';
import { radius, spacing, typography } from '../../theme/tokens';

import { useTheme, useThemedStyles } from '../../theme/ThemeProvider';
const statusColors = (colors: Palette): Record<string, { bg: string; fg: string }> => ({
  available: { bg: colors.primaryLight, fg: colors.primaryDark },
  approved: { bg: colors.primaryLight, fg: colors.primaryDark },
  paid: { bg: colors.primaryLight, fg: colors.primaryDark },
  pending: { bg: '#fef3c7', fg: colors.warning },
  partially_paid: { bg: '#fef3c7', fg: colors.warning },
  held: { bg: '#fef3c7', fg: colors.warning },
  season_reserved: { bg: '#e0e7ff', fg: '#4338ca' },
  blocked: { bg: '#fee2e2', fg: colors.danger },
  cancelled: { bg: '#fee2e2', fg: colors.danger },
  unpaid: { bg: '#f1f5f9', fg: colors.muted },
});

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const STATUS_COLORS = statusColors(colors);
  const palette = STATUS_COLORS[status] ?? { bg: '#f1f5f9', fg: colors.muted };
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <View style={[styles.dot, { backgroundColor: palette.fg }]} />
      <Text style={[styles.text, { color: palette.fg }]}>{label ?? status.replace(/_/g, ' ')}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  badge: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontSize: typography.caption, fontWeight: '700', textTransform: 'capitalize' },
});
