import { useCallback, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '../../i18n/I18nProvider';
import type { Palette } from '../../theme/tokens';

import { useTheme, useThemedStyles } from '../../theme/ThemeProvider';
type Props = {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  statusBarStyle?: 'light' | 'dark';
  /** Pull-to-refresh handler. Screens should re-fetch without a full loader. */
  onRefresh?: () => Promise<void> | void;
};

export function Screen({ children, scroll = true, padded = true, statusBarStyle, onRefresh }: Props) {
  const { mode, colors } = useTheme();
  const { t } = useI18n();
  const [refreshing, setRefreshing] = useState(false);
  const styles = useThemedStyles(makeStyles);
  const barStyle = statusBarStyle ?? (mode === 'dark' ? 'light' : 'dark');
  const handleRefresh = useCallback(async () => {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh, refreshing]);
  const content = (
    <View style={[styles.content, padded && styles.padded]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <StatusBar style={barStyle} />
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void handleRefresh()}
              colors={[colors.primary]}
              tintColor={colors.primary}
              title={t('refresh')}
            />
          ) : undefined}
        >
          {content}
        </ScrollView>
      ) : content}
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  content: { flex: 1 },
  padded: { padding: 16, gap: 12 },
});
