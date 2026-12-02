import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from '../shared/components/Button';
import { Screen } from '../shared/components/Screen';
import { colors, radius, spacing } from '../theme/tokens';

export default function Welcome() {
  const { t, language, setLanguage } = useI18n();
  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.mark}>
          <Text style={styles.markText}>KA</Text>
        </View>
        <Text style={styles.title}>{t('welcomeTitle')}</Text>
        <Text style={styles.subtitle}>{t('welcomeSubtitle')}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('customer')}</Text>
        <Text style={styles.cardText}>{t('customerDesc')}</Text>
        <Button title={t('customerBtn')} onPress={() => router.push('/login-customer')} />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('staff')}</Text>
        <Text style={styles.cardText}>{t('staffDesc')}</Text>
        <Button title={t('staffBtn')} variant="secondary" onPress={() => router.push('/login-staff')} />
      </View>

      <View style={styles.languageRow}>
        <Text style={styles.languageLabel}>{t('language')}: </Text>
        <Button
          title={language === 'en' ? 'বাংলা' : 'English'}
          variant="secondary"
          onPress={() => void setLanguage(language === 'en' ? 'bn' : 'en')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 8, paddingTop: 24, paddingBottom: 12 },
  mark: { width: 64, height: 64, borderRadius: radius.lg, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  markText: { color: colors.white, fontWeight: '800', fontSize: 24 },
  title: { fontSize: 26, fontWeight: '800', color: colors.text, marginTop: 12 },
  subtitle: { color: colors.muted, textAlign: 'center' },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 8 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  cardText: { color: colors.muted, marginBottom: 4 },
  languageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 8 },
  languageLabel: { color: colors.muted },
});
