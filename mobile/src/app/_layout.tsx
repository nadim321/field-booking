import { Stack } from 'expo-router';
import { AuthProvider } from '../auth/AuthProvider';
import { I18nProvider } from '../i18n/I18nProvider';
import { useNotificationObserver, usePushRegistration } from '../shared/push/notifications';
import { colors } from '../theme/tokens';

function AppShell() {
  useNotificationObserver();
  usePushRegistration();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_right',
      }}
    />
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <I18nProvider>
        <AppShell />
      </I18nProvider>
    </AuthProvider>
  );
}
