import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../../auth/AuthProvider';
import { useI18n } from '../../../i18n/I18nProvider';
import { Button } from '../../../shared/components/Button';
import { Screen } from '../../../shared/components/Screen';
import { colors, radius, spacing } from '../../../theme/tokens';

export default function StaffProfile() {
  const { session, signOut } = useAuth();
  const { t, language, setLanguage } = useI18n();
  const staff = session?.role === 'staff' ? session.staff : null;

  return (
    <Screen>
      <Text style={styles.heading}>{t('profile')}</Text>
      <View style={styles.card}>
        <Text style={styles.label}>{t('signedInAs')} ({t('staff')})</Text>
        <Text style={styles.value}>{staff?.username ?? '—'}</Text>
        <Text style={styles.label}>Role</Text>
        <Text style={styles.value}>{staff?.role ?? '—'}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>{t('language')}</Text>
        <View style={styles.row}>
          <Button title="English" variant={language === 'en' ? 'primary' : 'secondary'} onPress={() => void setLanguage('en')} />
          <Button title="বাংলা" variant={language === 'bn' ? 'primary' : 'secondary'} onPress={() => void setLanguage('bn')} />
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

const styles = StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 6 },
  label: { color: colors.muted, fontSize: 13 },
  value: { color: colors.text, fontWeight: '700', fontSize: 16 },
  row: { flexDirection: 'row', gap: 8 },
  hint: { color: colors.muted, fontSize: 13 },
});
