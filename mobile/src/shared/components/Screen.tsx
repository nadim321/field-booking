import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import type { Palette } from '../../theme/tokens';

import { useTheme, useThemedStyles } from '../../theme/ThemeProvider';
type Props = {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  statusBarStyle?: 'light' | 'dark';
};

export function Screen({ children, scroll = true, padded = true, statusBarStyle }: Props) {
  const { mode } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const barStyle = statusBarStyle ?? (mode === 'dark' ? 'light' : 'dark');
  const content = (
    <View style={[styles.content, padded && styles.padded]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <StatusBar style={barStyle} />
      {scroll ? <ScrollView contentContainerStyle={styles.scroll}>{content}</ScrollView> : content}
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  content: { flex: 1 },
  padded: { padding: 16, gap: 12 },
});
