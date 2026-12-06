import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useAuth } from '../../../auth/AuthProvider';
import { isManagerRole } from '../../../auth/session';
import { useI18n } from '../../../i18n/I18nProvider';
import { Screen } from '../../../shared/components/Screen';
import type { Palette } from '../../../theme/tokens';
import { radius, shadow, spacing, typography } from '../../../theme/tokens';

import { useTheme, useThemedStyles } from '../../../theme/ThemeProvider';
type LinkItem = { label: string; icon: string; route: string; manager?: boolean; owner?: boolean };

export default function StaffMore() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { session } = useAuth();
  const { t } = useI18n();
  const staff = session?.role === 'staff' ? session.staff : null;
  const manager = !!staff && isManagerRole(staff.role);
  const owner = !!staff && ['admin', 'owner'].includes(staff.role);

  const links: LinkItem[] = [
    { label: t('dashboard'), icon: 'dashboard', route: '/staff/dashboard' },
    { label: t('collections'), icon: 'payments', route: '/staff/collections' },
    { label: t('notifications'), icon: 'notifications', route: '/staff/notifications' },
    { label: t('calendar'), icon: 'calendar-month', route: '/staff/calendar' },
    { label: t('seasonRequests'), icon: 'event-repeat', route: '/staff/dashboard' },
    { label: t('fieldConfiguration'), icon: 'sports-soccer', route: '/staff/field-config', manager: true },
    { label: t('slotSetup'), icon: 'schedule', route: '/staff/slot-setup', manager: true },
    { label: t('teamAccess'), icon: 'group', route: '/staff/admins', owner: true },
    { label: t('changePassword'), icon: 'lock', route: '/staff/change-password' },
  ];

  return (
    <Screen>
      <Text style={styles.heading}>{t('more')}</Text>
      <View style={styles.card}>
        {links.filter((link) => (!link.manager || manager) && (!link.owner || owner)).map((link) => (
          <Pressable key={link.route + link.label} onPress={() => router.push(link.route as never)} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
            <MaterialIcons name={link.icon as never} size={22} color={colors.primary} />
            <Text style={styles.linkText}>{link.label}</Text>
            <MaterialIcons name="chevron-right" size={20} color={colors.muted} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: typography.title, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden', marginTop: spacing.xs, ...shadow.md },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
  linkText: { flex: 1, fontSize: 16, color: colors.text, fontWeight: '600' },
  pressed: { backgroundColor: colors.primaryLight },
});
