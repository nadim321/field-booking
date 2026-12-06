import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { LoadingView } from '../../shared/components/StateViews';
import { useTheme } from '../../theme/ThemeProvider';

export default function StaffLayout() {
  const { colors } = useTheme();
  const { session, ready } = useAuth();
  if (!ready) return <LoadingView />;
  if (session?.role !== 'staff') return <Redirect href="/welcome" />;

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTintColor: colors.primaryDark,
        headerStyle: { backgroundColor: colors.surface },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Staff' }} />
      <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
      <Stack.Screen name="collections" options={{ title: 'Collections' }} />
      <Stack.Screen name="collection-history" options={{ title: 'Collection history' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="admins" options={{ title: 'Team access' }} />
      <Stack.Screen name="change-password" options={{ title: 'Change password' }} />
      <Stack.Screen name="field-config" options={{ title: 'Field configuration' }} />
      <Stack.Screen name="slot-setup" options={{ title: 'Slot setup' }} />
      <Stack.Screen name="calendar" options={{ title: 'Calendar' }} />
      <Stack.Screen name="dashboard" options={{ title: 'Dashboard' }} />
    </Stack>
  );
}
