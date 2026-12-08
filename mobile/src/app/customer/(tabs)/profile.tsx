import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useAuth } from '../../../auth/AuthProvider';
import { useI18n } from '../../../i18n/I18nProvider';
import { Button } from '../../../shared/components/Button';
import { Screen } from '../../../shared/components/Screen';
import type { Palette } from '../../../theme/tokens';
import { radius, shadow, spacing, typography } from '../../../theme/tokens';

import { useTheme, useThemedStyles } from '../../../theme/ThemeProvider';
export default function CustomerProfile() {
  const styles = useThemedStyles(makeStyles);
  const { mode, toggle, colors } = useTheme();
  const { session, signOut } = useAuth();
  const { t, language, setLanguage } = useI18n();

  return (
    <Screen>
      <Text style={styles.heading}>{t('profile')}</Text>
      <View style={styles.card}>
        <Text style={styles.label}>{t('signedInAs')} ({t('customer')})</Text>
        <Text style={styles.value}>
          {session?.role === 'customer' ? session.customer.phone : '—'}
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.themeRow}>
          <View style={[styles.themeIcon, { backgroundColor: colors.primaryLight }]}>
            <MaterialIcons name={mode === 'dark' ? 'dark-mode' : 'light-mode'} size={20} color={colors.primaryDark} />
          </View>
          <View style={styles.themeCopy}>
            <Text style={styles.label}>{t('theme')}</Text>
            <Text style={styles.value}>{mode === 'dark' ? t('themeDark') : t('themeLight')}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => void toggle()}
            style={({ pressed }) => [styles.themeToggle, pressed && styles.pressed, { backgroundColor: colors.primary, borderColor: colors.primary }]}
          >
            <MaterialIcons name={mode === 'dark' ? 'light-mode' : 'dark-mode'} size={16} color={colors.white} />
            <Text style={styles.themeToggleText}>{mode === 'dark' ? t('themeLight') : t('themeDark')}</Text>
          </Pressable>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/turf-picker')}
        style={({ pressed }) => [styles.card, styles.turfRow, pressed && styles.pressed]}
      >
        <View style={[styles.themeIcon, { backgroundColor: colors.primaryLight }]}>
          <MaterialIcons name="place" size={20} color={colors.primaryDark} />
        </View>
        <View style={styles.themeCopy}>
          <Text style={styles.label}>{t('currentTurf')}</Text>
          <Text style={styles.value}>{t('changeTurf')}</Text>
        </View>
        <MaterialIcons name="chevron-right" size={20} color={colors.muted} />
      </Pressable>

      <View style={styles.card}>
        <Text style={styles.label}>{t('language')}</Text>
        <View style={styles.row}>
          <View style={styles.rowItem}>
            <Button
              title="English"
              variant={language === 'en' ? 'primary' : 'secondary'}
              onPress={() => void setLanguage('en')}
            />
          </View>
          <View style={styles.rowItem}>
            <Button
              title="বাংলা"
              variant={language === 'bn' ? 'primary' : 'secondary'}
              onPress={() => void setLanguage('bn')}
            />
          </View>
        </View>
      </View>

      <Button
        title={t('switchRole')}
        variant="secondary"
        onPress={async () => {
          await signOut();
          router.replace('/welcome');
        }}
      />
      <Text style={styles.hint}>{t('changeRole')}</Text>
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: typography.title, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, ...shadow.md },
  label: { color: colors.muted, fontSize: 13 },
  value: { color: colors.text, fontWeight: '700', fontSize: 16 },
  themeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  turfRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  themeIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  themeCopy: { flex: 1 },
  themeToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1.5 },
  themeToggleText: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
  pressed: { opacity: 0.8 },
  row: { flexDirection: 'row', gap: 8 },
  rowItem: { flex: 1 },
  hint: { color: colors.muted, fontSize: 13 },
});
