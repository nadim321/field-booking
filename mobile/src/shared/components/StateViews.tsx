import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Button } from './Button';
import { useI18n } from '../../i18n/I18nProvider';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing } from '../../theme/tokens';

import { useTheme, useThemedStyles } from '../../theme/ThemeProvider';
export function LoadingView() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={styles.message}>{t('loading')}</Text>
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { t } = useI18n();
  return (
    <View style={styles.center}>
      <View style={[styles.iconWrap, { backgroundColor: '#fee2e2' }]}>
        <MaterialIcons name="error-outline" size={30} color={colors.danger} />
      </View>
      <Text style={[styles.message, styles.error]}>{message}</Text>
      {onRetry && <Button title={t('retry')} onPress={onRetry} variant="secondary" />}
    </View>
  );
}

export function EmptyView({ message }: { message: string }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.center}>
      <View style={styles.iconWrap}>
        <MaterialIcons name="sports-soccer" size={30} color={colors.primary} />
      </View>
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  center: {
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.sm,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  message: { color: colors.muted, textAlign: 'center' },
  error: { color: colors.danger },
});
