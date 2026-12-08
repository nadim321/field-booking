import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { listTurfs, type Turf } from '../api/directory';
import { useI18n } from '../i18n/I18nProvider';
import { getSelectedHost } from '../lib/tenant';
import { Button } from '../shared/components/Button';
import { Screen } from '../shared/components/Screen';
import type { Palette } from '../theme/tokens';
import { radius, shadow, spacing, typography } from '../theme/tokens';

import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
export default function Welcome() {
  const styles = useThemedStyles(makeStyles);
  const { colors, gradients } = useTheme();
  const { t, language, setLanguage } = useI18n();
  const [currentTurf, setCurrentTurf] = useState<Turf | null>(null);
  const [selectedHost, setSelectedHost] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.all([listTurfs(), getSelectedHost()])
      .then(([turfs, host]) => {
        if (!active) return;
        setSelectedHost(host);
        setCurrentTurf(turfs.find(turf => turf.host === host) ?? null);
      })
      .catch(async () => {
        if (!active) return;
        setSelectedHost(await getSelectedHost());
      });
    return () => { active = false; };
  }, []);

  return (
    <Screen padded={false}>
      <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.mark}>
          <MaterialIcons name="sports-soccer" size={40} color={colors.primaryDark} />
        </View>
        <Text style={styles.title}>{t('welcomeTitle')}</Text>
        <Text style={styles.subtitle}>{t('welcomeSubtitle')}</Text>
        <View style={styles.pitchLine} />
      </LinearGradient>

      <View style={styles.body}>
        <View style={styles.card}>
          <View style={[styles.cardIcon, { backgroundColor: colors.primaryLight }]}>
            <MaterialIcons name="person-outline" size={24} color={colors.primaryDark} />
          </View>
          <View style={styles.cardCopy}>
            <Text style={styles.cardTitle}>{t('customer')}</Text>
            <Text style={styles.cardText}>{t('customerDesc')}</Text>
          </View>
          <Button title={t('customerBtn')} onPress={() => router.push('/login-customer')} />
        </View>

        <View style={styles.card}>
          <View style={[styles.cardIcon, { backgroundColor: '#e0e7ff' }]}>
            <MaterialIcons name="admin-panel-settings" size={24} color="#4338ca" />
          </View>
          <View style={styles.cardCopy}>
            <Text style={styles.cardTitle}>{t('staff')}</Text>
            <Text style={styles.cardText}>{t('staffDesc')}</Text>
          </View>
          <Button title={t('staffBtn')} variant="secondary" onPress={() => router.push('/login-staff')} />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/turf-picker')}
          style={({ pressed }) => [styles.turfRow, pressed && styles.pressed]}
        >
          <MaterialIcons name="place" size={18} color={colors.primaryDark} />
          <View style={styles.turfCopy}>
            <Text style={styles.turfLabel}>{t('currentTurf')}</Text>
            <Text style={styles.turfValue}>
              {currentTurf?.name ?? selectedHost.replace(/^https?:\/\//, '')}
            </Text>
          </View>
          <Text style={styles.turfChange}>{t('changeTurf')}</Text>
          <MaterialIcons name="chevron-right" size={18} color={colors.muted} />
        </Pressable>

        <View style={styles.languageRow}>
          <MaterialIcons name="language" size={18} color={colors.muted} />
          <Text style={styles.languageLabel}>{t('language')}:</Text>
          <Button
            title={language === 'en' ? 'বাংলা' : 'English'}
            variant="secondary"
            onPress={() => void setLanguage(language === 'en' ? 'bn' : 'en')}
          />
        </View>
      </View>
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  hero: {
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: 8,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  mark: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.md,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  title: { fontSize: typography.hero, fontWeight: '800', color: colors.white, marginTop: 12, textAlign: 'center' },
  subtitle: { color: 'rgba(255,255,255,0.85)', textAlign: 'center', fontSize: typography.bodyLarge },
  pitchLine: { width: 60, height: 4, borderRadius: 2, backgroundColor: colors.accent, marginTop: 10 },
  body: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadow.md,
  },
  cardIcon: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  cardCopy: { gap: 2 },
  cardTitle: { fontSize: typography.subtitle, fontWeight: '800', color: colors.text },
  cardText: { color: colors.muted, fontSize: typography.body },
  turfRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.lg, padding: spacing.md, ...shadow.md,
  },
  turfCopy: { flex: 1, gap: 2 },
  turfLabel: { color: colors.muted, fontSize: 12 },
  turfValue: { color: colors.text, fontWeight: '800', fontSize: 15 },
  turfChange: { color: colors.primaryDark, fontWeight: '700', fontSize: 13 },
  pressed: { opacity: 0.8 },
  languageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  languageLabel: { color: colors.muted, fontWeight: '600' },
});
