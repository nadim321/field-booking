import { Redirect } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import { LoadingView } from '../shared/components/StateViews';

export default function Index() {
  const { session, ready } = useAuth();
  if (!ready) return <LoadingView />;
  if (session?.role === 'customer') return <Redirect href="/customer" />;
  if (session?.role === 'staff') return <Redirect href="/staff" />;
  return <Redirect href="/welcome" />;
}
