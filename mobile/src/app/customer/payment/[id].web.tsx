// react-native-webview has no web implementation, so the native payment screen
// (which renders an in-app WebView) crashes on expo start --web. On the web we
// send the browser to the hosted gateway page instead; the gateway returns to
// the website's ?payment=check route, which verifies and shows the result.
import { useEffect } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../../../i18n/I18nProvider';
import { Button } from '../../../shared/components/Button';
import { Screen } from '../../../shared/components/Screen';
import type { Palette } from '../../../theme/tokens';
import { spacing, typography } from '../../../theme/tokens';
import { useThemedStyles } from '../../../theme/ThemeProvider';

export default function PaymentScreen() {
  const styles = useThemedStyles(makeStyles);
  const { t } = useI18n();
  const { id, url } = useLocalSearchParams<{ id: string; url: string }>();

  useEffect(() => {
    if (!url) return;
    // Only auto-redirect the first time: coming back from the gateway should
    // not re-open the same (already consumed) session in an endless loop.
    const key = `payment-redirect:${url}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      // sessionStorage can be unavailable in private browsing; redirect anyway
    }
    window.location.assign(url);
  }, [url]);

  return (
    <Screen>
      <View style={styles.center}>
        <Text style={styles.heading}>{t('paymentStatus')}</Text>
        <Text style={styles.message}>
          {url
            ? 'You are being redirected to the secure payment page. If nothing happens, use the button below.'
            : 'The payment session is unavailable. Please go back and try again.'}
        </Text>
        <View style={styles.actions}>
          {url ? (
            <Button title="Open payment page" onPress={() => window.location.assign(url)} />
          ) : null}
          <Button
            variant="secondary"
            title={t('back')}
            onPress={() => router.replace(`/customer/booking/${id}` as never)}
          />
        </View>
      </View>
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', gap: 12 },
  heading: { fontSize: typography.title, fontWeight: '800', color: colors.text, textAlign: 'center' },
  message: { fontSize: typography.body, color: colors.muted, textAlign: 'center' },
  actions: { gap: spacing.sm, marginTop: spacing.md },
});
