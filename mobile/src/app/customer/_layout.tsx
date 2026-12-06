import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { LoadingView } from '../../shared/components/StateViews';
import { useTheme } from '../../theme/ThemeProvider';

export default function CustomerLayout() {
  const { colors } = useTheme();
  const { session, ready } = useAuth();
  if (!ready) return <LoadingView />;
  if (session?.role !== 'customer') return <Redirect href="/welcome" />;

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTintColor: colors.primaryDark,
        headerStyle: { backgroundColor: colors.surface },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Kickoff Arena' }} />
      <Stack.Screen name="slot/[id]" options={{ title: 'Book slot' }} />
      <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
      <Stack.Screen name="payment/[id]" options={{ title: 'Payment' }} />
      <Stack.Screen name="season" options={{ title: 'Season' }} />
    </Stack>
  );
}
