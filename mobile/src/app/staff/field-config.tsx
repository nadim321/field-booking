import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { getAdminSettings, updateAdminSettings } from '../../api/admin';
import type { VenueSettings } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { isManagerRole } from '../../auth/session';
import { useI18n } from '../../i18n/I18nProvider';
import { errorMessage } from '../../lib/http';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { Screen } from '../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../shared/components/StateViews';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing } from '../../theme/tokens';

import { useThemedStyles } from '../../theme/ThemeProvider';
export default function FieldConfigScreen() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();
  const manager = session?.role === 'staff' && isManagerRole(session.staff.role);
  const [data, setData] = useState<VenueSettings | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (session?.role !== 'staff' || !manager) { setLoading(false); return; }
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const settings = await getAdminSettings(session.token);
      setData(settings);
      setForm({
        turf_name: settings.turf_name || '',
        turf_address: settings.turf_address || '',
        turf_phone: settings.turf_phone || '',
        turf_email: settings.turf_email || '',
        turf_whatsapp: settings.turf_whatsapp || '',
        turf_maps_url: settings.turf_maps_url || '',
        turf_description: settings.turf_description || '',
        advance_payment_percentage: String(settings.advance_payment_percentage ?? 25),
        turf_facilities: (settings.turf_facilities || []).join(', '),
      });
    } catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  }, [session, manager]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function save() {
    if (session?.role !== 'staff') return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const percentage = Number(form.advance_payment_percentage);
      await updateAdminSettings(session.token, {
        turf_name: form.turf_name,
        turf_address: form.turf_address,
        turf_phone: form.turf_phone,
        turf_email: form.turf_email,
        turf_whatsapp: form.turf_whatsapp,
        turf_maps_url: form.turf_maps_url,
        turf_description: form.turf_description,
        advance_payment_percentage: percentage,
        turf_facilities: form.turf_facilities.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setNotice(t('saved'));
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  function set(key: string, value: string) { setForm((prev) => ({ ...prev, [key]: value })); }

  if (!manager) return <Screen><EmptyView message={t('managerOnly')} /></Screen>;

  return (
    <Screen onRefresh={() => load(true)}>
      <Text style={styles.heading}>{t('fieldConfiguration')}</Text>
      {loading && <LoadingView />}
      {!loading && error && !data && <ErrorView message={error} onRetry={() => void load()} />}
      {!!error && data && <Text style={styles.error}>{error}</Text>}
      {!!notice && <Text style={styles.notice}>{notice}</Text>}

      {data && (
        <View style={styles.card}>
          <Field label={t('turfName')} value={form.turf_name} onChangeText={(v) => set('turf_name', v)} />
          <Field label={t('turfAddress')} value={form.turf_address} onChangeText={(v) => set('turf_address', v)} />
          <Field label={t('turfPhone')} value={form.turf_phone} onChangeText={(v) => set('turf_phone', v)} keyboardType="phone-pad" />
          <Field label={t('turfWhatsapp')} value={form.turf_whatsapp} onChangeText={(v) => set('turf_whatsapp', v)} keyboardType="phone-pad" />
          <Field label={t('email')} value={form.turf_email} onChangeText={(v) => set('turf_email', v)} keyboardType="email-address" />
          <Field label={t('mapsLink')} value={form.turf_maps_url} onChangeText={(v) => set('turf_maps_url', v)} />
          <Field label={t('description')} value={form.turf_description} onChangeText={(v) => set('turf_description', v)} multiline />
          <Field label={t('facilities')} value={form.turf_facilities} onChangeText={(v) => set('turf_facilities', v)} placeholder="Floodlights, Parking, Changing room" />
          <Field label={t('advancePercentage')} value={form.advance_payment_percentage} onChangeText={(v) => set('advance_payment_percentage', v)} keyboardType="numeric" />
          <Button title={t('save')} onPress={save} loading={busy} />
        </View>
      )}
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 12, ...shadow.md},
  error: { color: colors.danger },
  notice: { color: colors.success },
});
