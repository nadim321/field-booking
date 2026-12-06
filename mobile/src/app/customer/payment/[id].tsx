import { useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { API_BASE_URL } from '../../../lib/config';
import type { Palette } from '../../../theme/tokens';
import { spacing } from '../../../theme/tokens';

import { useThemedStyles } from '../../../theme/ThemeProvider';
const RETURN_PATTERN = /\/api\/payments\/(success|fail|cancel)(\?|$)/i;
// Gateway redirects back to the website with ?payment=success|error|check.
const WEBSITE_RETURN_PATTERN = /[?&]payment=(success|error|check)\b/i;

export default function PaymentScreen() {
  const styles = useThemedStyles(makeStyles);
  const { id, url } = useLocalSearchParams<{ id: string; url: string }>();
  const handled = useRef(false);
  const [loading, setLoading] = useState(true);

  function shouldLoad(navigation: WebViewNavigation): boolean {
    if (handled.current) return false;
    if (RETURN_PATTERN.test(navigation.url) || WEBSITE_RETURN_PATTERN.test(navigation.url) || navigation.url.includes(`${API_BASE_URL}/bookings/`)) {
      handled.current = true;
      router.replace(`/customer/booking/${id}` as never);
      return false;
    }
    return true;
  }

  return (
    <View style={styles.root}>
      {loading && <Text style={styles.loading}>Loading secure payment…</Text>}
      <WebView
        source={{ uri: url }}
        style={styles.webview}
        onLoadEnd={() => setLoading(false)}
        onShouldStartLoadWithRequest={shouldLoad}
        onNavigationStateChange={(navigation) => {
          if (!handled.current) {
            if (RETURN_PATTERN.test(navigation.url) || WEBSITE_RETURN_PATTERN.test(navigation.url)) {
              handled.current = true;
              router.replace(`/customer/booking/${id}` as never);
            }
          }
        }}
      />
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  webview: { flex: 1 },
  loading: { position: 'absolute', top: spacing.md, alignSelf: 'center', zIndex: 1, color: colors.muted },
});
