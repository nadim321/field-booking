import { Stack } from 'expo-router';
import { AuthProvider } from '../auth/AuthProvider';
import { I18nProvider } from '../i18n/I18nProvider';
import { useAppVersionCheck } from '../hooks/useAppVersionCheck';
import { useNotificationChannel, useNotificationObserver, usePushRegistration } from '../shared/push/notifications';
import { useTheme, ThemeProvider } from '../theme/ThemeProvider';

function AppShell() {
  const { colors } = useTheme();
  useNotificationChannel();
  useNotificationObserver();
  usePushRegistration();
  useAppVersionCheck();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_right',
        headerStyle: { backgroundColor: colors.surface },
        headerShadowVisible: false,
        headerTintColor: colors.primaryDark,
        headerTitleStyle: { fontWeight: '800', color: colors.text },
      }}
    />
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <I18nProvider>
          <AppShell />
        </I18nProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
