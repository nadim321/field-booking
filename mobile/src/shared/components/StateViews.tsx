import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Button } from './Button';
import { useI18n } from '../../i18n/I18nProvider';
import { colors, spacing } from '../../theme/tokens';

export function LoadingView() {
  const { t } = useI18n();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={styles.message}>{t('loading')}</Text>
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <View style={styles.center}>
      <Text style={[styles.message, styles.error]}>{message}</Text>
      {onRetry && <Button title={t('retry')} onPress={onRetry} variant="secondary" />}
    </View>
  );
}

export function EmptyView({ message }: { message: string }) {
  return (
    <View style={styles.center}>
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { padding: spacing.xl, alignItems: 'center', justifyContent: 'center', gap: 12 },
  message: { color: colors.muted, textAlign: 'center' },
  error: { color: colors.danger },
});
