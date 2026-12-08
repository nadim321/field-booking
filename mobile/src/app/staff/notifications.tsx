import { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { getNotification, getNotifications, resendNotification, retryNotification } from '../../api/admin';
import { newUuid } from '../../api/uuid';
import type { NotificationDetail, NotificationJob, NotificationPage } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { displayDateTime } from '../../lib/format';
import { errorMessage } from '../../lib/http';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { Screen } from '../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../shared/components/StateViews';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing } from '../../theme/tokens';

import { useThemedStyles } from '../../theme/ThemeProvider';
const STATUSES = ['', 'queued', 'processing', 'retrying', 'simulated', 'sent', 'failed', 'skipped'];

export default function NotificationsScreen() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();
  const [bookingId, setBookingId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<NotificationPage | null>(null);
  const [detail, setDetail] = useState<NotificationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (session?.role !== 'staff') return;
    if (!quiet) setLoading(true);
    setError(null);
    try {
      setData(await getNotifications(session.token, {
        page, status: status || undefined,
        booking_id: bookingId ? Number(bookingId) : undefined,
      }));
    } catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  }, [session, page, status, bookingId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function open(job: NotificationJob) {
    if (session?.role !== 'staff') return;
    try { setDetail(await getNotification(session.token, job.id)); }
    catch (err) { setError(errorMessage(err)); }
  }

  async function send(job: NotificationJob) {
    if (session?.role !== 'staff') return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const result = job.can_resend
        ? await resendNotification(session.token, job.id, newUuid())
        : await retryNotification(session.token, job.id);
      setNotice(result.message || t('queued'));
      setDetail(null);
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  if (session?.role !== 'staff') return null;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <Screen onRefresh={() => load(true)}>
      <Text style={styles.heading}>{t('notifications')}</Text>
      {data && <Text style={styles.meta}>{data.mode === 'relay' ? t('smsRelayMode') : t('smsMockMode')}</Text>}
      {!!notice && <Text style={styles.notice}>{notice}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}

      <View style={styles.card}>
        <Field label={t('bookingId')} value={bookingId} onChangeText={(v) => { setBookingId(v.replace(/\D/g, '')); setPage(1); }} keyboardType="number-pad" placeholder="e.g. 52" />
        <Text style={styles.label}>{t('status')}</Text>
        <View style={styles.chips}>
          {STATUSES.map((item) => (
            <Pressable
              key={item || 'all'}
              onPress={() => { setStatus(item); setPage(1); }}
              style={[styles.chip, status === item && styles.chipActive]}
            >
              <Text style={[styles.chipText, status === item && styles.chipTextActive]}>{item || t('all')}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {loading && <LoadingView />}
      {!loading && error && !data && <ErrorView message={error} onRetry={() => void load()} />}
      {!loading && data?.items.length === 0 && <EmptyView message={t('noData')} />}

      {!loading && data && (
        <FlatList
          data={data.items}
          keyExtractor={(item) => String(item.id)}
          scrollEnabled={false}
          renderItem={({ item }) => (
            <Pressable onPress={() => void open(item)} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.strong}>#{item.id} · {item.event}</Text>
                <Text style={[styles.badge, item.status === 'failed' && styles.badgeFailed]}>{item.status}</Text>
              </View>
              <Text style={styles.meta}>{t('booking')} #{item.booking_id} · {item.recipient}</Text>
              <Text style={styles.meta}>{displayDateTime(item.scheduled_at)} · {t('attempts')}: {item.attempts}</Text>
              {!!item.delivery_status && <Text style={styles.meta}>{item.delivery_status}</Text>}
              <View style={styles.row}>
                <Button title={t('viewBooking')} variant="secondary" onPress={() => router.push(`/staff/booking/${item.booking_id}` as never)} />
                {(item.can_resend || item.can_retry) && (
                  <Button title={item.can_resend ? t('resend') : t('retry')} onPress={() => void send(item)} loading={busy} />
                )}
              </View>
            </Pressable>
          )}
        />
      )}

      {pages > 1 && (
        <View style={styles.row}>
          <Button title="‹" variant="secondary" disabled={page <= 1} onPress={() => setPage((p) => p - 1)} />
          <Text style={styles.strong}>{page} / {pages}</Text>
          <Button title="›" variant="secondary" disabled={page >= pages} onPress={() => setPage((p) => p + 1)} />
        </View>
      )}

      {detail && (
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.strong}>{t('details')} #{detail.id}</Text>
            <Button title="✕" variant="secondary" onPress={() => setDetail(null)} />
          </View>
          <Text style={styles.meta}>{detail.message}</Text>
          {!!detail.last_error && <Text style={styles.error}>{detail.last_error}</Text>}
          {detail.history.map((entry) => (
            <Text key={entry.id} style={styles.meta}>
              #{entry.attempt_number} · {entry.outcome} · {displayDateTime(entry.started_at)}
            </Text>
          ))}
        </View>
      )}
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 8, ...shadow.md},
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  strong: { color: colors.text, fontWeight: '800', fontSize: 15 },
  label: { color: colors.muted, fontWeight: '600' },
  meta: { color: colors.muted },
  notice: { color: colors.success },
  error: { color: colors.danger },
  badge: { color: colors.primary, fontWeight: '700', fontSize: 12 },
  badgeFailed: { color: colors.danger },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.muted, fontSize: 12 },
  chipTextActive: { color: colors.white },
});
