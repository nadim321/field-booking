import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../theme/tokens';

const STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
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
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const palette = STATUS_COLORS[status] ?? { bg: '#f1f5f9', fg: colors.muted };
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.text, { color: palette.fg }]}>{label ?? status.replace(/_/g, ' ')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 4, alignSelf: 'flex-start' },
  text: { fontSize: 12, fontWeight: '700' },
});
