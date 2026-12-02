import { Tabs } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useI18n } from '../../../i18n/I18nProvider';
import { colors } from '../../../theme/tokens';

export default function StaffTabs() {
  const { t } = useI18n();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('staffTitle'),
          tabBarIcon: ({ color, size }) => <MaterialIcons name="search" size={size} color={color as never} />,
        }}
      />
      <Tabs.Screen
        name="operations"
        options={{
          title: t('operations'),
          tabBarIcon: ({ color, size }) => <MaterialIcons name="calculate" size={size} color={color as never} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: t('more'),
          tabBarIcon: ({ color, size }) => <MaterialIcons name="apps" size={size} color={color as never} />,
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
