import { Tabs } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useI18n } from '../../../i18n/I18nProvider';
import { useTheme } from '../../../theme/ThemeProvider';

export default function CustomerTabs() {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          height: 64,
          paddingTop: 6,
          paddingBottom: 8,
          borderTopColor: colors.border,
          backgroundColor: colors.surface,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('browseTitle'),
          tabBarIcon: ({ color, size }) => <MaterialIcons name="calendar-month" size={size} color={color as never} />,
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: t('myBookings'),
          tabBarIcon: ({ color, size }) => <MaterialIcons name="receipt-long" size={size} color={color as never} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('profile'),
          tabBarIcon: ({ color, size }) => <MaterialIcons name="person" size={size} color={color as never} />,
        }}
      />
    </Tabs>
  );
}
