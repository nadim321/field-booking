import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { createSlot, deleteSlot, getAdminSlots, updateSlot } from '../../api/admin';
import type { SlotTemplate } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { isManagerRole } from '../../auth/session';
import { useI18n } from '../../i18n/I18nProvider';
import { displayTime } from '../../lib/format';
import { errorMessage } from '../../lib/http';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { Screen } from '../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../shared/components/StateViews';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing } from '../../theme/tokens';

import { useThemedStyles } from '../../theme/ThemeProvider';
const CATEGORIES: { id: string; label: string }[] = [
  { id: '1', label: 'Morning' },
  { id: '2', label: 'Afternoon' },
  { id: '3', label: 'Evening' },
  { id: '4', label: 'Night' },
  { id: '5', label: 'Midnight' },
];

function categoryLabel(value: string | null): string {
  if (!value) return 'Uncategorized';
  return CATEGORIES.find((c) => c.id === String(value))?.label || `Category ${value}`;
}

export default function SlotSetupScreen() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();
  const manager = session?.role === 'staff' && isManagerRole(session.staff.role);
  const [items, setItems] = useState<SlotTemplate[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<SlotTemplate | 'new' | null>(null);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [price, setPrice] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [category, setCategory] = useState<string>('');

  const load = useCallback(async (quiet = false) => {
    if (session?.role !== 'staff' || !manager) { setLoading(false); return; }
    if (!quiet) setLoading(true);
    setError(null);
    try { setItems(await getAdminSlots(session.token)); }
    catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  }, [session, manager]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  function startCreate() {
    setEditing('new'); setStartTime(''); setEndTime(''); setPrice(''); setIsActive(true); setCategory('');
    setError(null); setNotice(null);
  }

  function startEdit(slot: SlotTemplate) {
    setEditing(slot);
    setStartTime(slot.start_time); setEndTime(slot.end_time);
    setPrice(String(slot.price)); setIsActive(Boolean(slot.is_active)); setCategory(slot.category ? String(slot.category) : '');
    setError(null); setNotice(null);
  }

  async function save() {
    if (session?.role !== 'staff' || !editing) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const input = {
        start_time: startTime, end_time: endTime, price: price.trim(), is_active: isActive ? 1 : 0,
        category: category || null, ...(category ? {} : { category_clear: true }),
      };
      if (editing === 'new') await createSlot(session.token, input);
      else await updateSlot(session.token, editing.id, input);
      setNotice(t('saved'));
      setEditing(null);
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  async function remove(slot: SlotTemplate) {
    if (session?.role !== 'staff') return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await deleteSlot(session.token, slot.id);
      setNotice(t('saved'));
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  if (!manager) return <Screen><EmptyView message={t('managerOnly')} /></Screen>;

  return (
    <Screen onRefresh={() => load(true)}>
      <Text style={styles.heading}>{t('slotSetup')}</Text>
      {!!notice && <Text style={styles.notice}>{notice}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}
      <Button title={t('addSlot')} onPress={startCreate} />

      {editing && (
        <View style={styles.card}>
          <Text style={styles.strong}>{editing === 'new' ? t('addSlot') : `${t('edit')} #${editing.id}`}</Text>
          <Field label={t('startTime')} value={startTime} onChangeText={setStartTime} placeholder="18:00" />
          <Field label={t('endTime')} value={endTime} onChangeText={setEndTime} placeholder="19:00" />
          <Field label={t('price')} value={price} onChangeText={setPrice} keyboardType="numeric" />
          <Text style={styles.label}>{t('category')}</Text>
          <View style={styles.row}>
            <Button title={t('uncategorized')} variant={!category ? 'primary' : 'secondary'} onPress={() => setCategory('')} />
            {CATEGORIES.map((item) => (
              <Button key={item.id} title={item.label} variant={category === item.id ? 'primary' : 'secondary'} onPress={() => setCategory(item.id)} />
            ))}
          </View>
          <View style={styles.row}>
            <Button title={isActive ? t('active') : t('inactive')} variant={isActive ? 'primary' : 'secondary'} onPress={() => setIsActive(!isActive)} />
          </View>
          <View style={styles.row}>
            <Button title={t('save')} onPress={save} loading={busy} disabled={!startTime || !endTime || !price} />
            <Button title={t('cancel')} variant="secondary" onPress={() => setEditing(null)} />
          </View>
        </View>
      )}

      {loading && <LoadingView />}
      {!loading && error && !items && <ErrorView message={error} onRetry={() => void load()} />}
      {!loading && items?.length === 0 && <EmptyView message={t('noData')} />}
      {!loading && items?.map((slot) => (
        <View key={slot.id} style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.strong}>{displayTime(slot.start_time)} – {displayTime(slot.end_time)}</Text>
            <Text style={[styles.badge, !slot.is_active && styles.badgeOff]}>{slot.is_active ? t('active') : t('inactive')}</Text>
          </View>
          <Text style={styles.meta}>{categoryLabel(slot.category)} · ৳{slot.price}</Text>
          <View style={styles.row}>
            <Button title={t('edit')} variant="secondary" onPress={() => startEdit(slot)} />
            <Button title={t('delete')} variant="danger" onPress={() => void remove(slot)} loading={busy} />
          </View>
        </View>
      ))}
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: 8, ...shadow.md},
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  strong: { color: colors.text, fontWeight: '800', fontSize: 16 },
  label: { color: colors.muted, fontWeight: '600' },
  meta: { color: colors.muted },
  notice: { color: colors.success },
  error: { color: colors.danger },
  badge: { color: colors.success, fontWeight: '700', fontSize: 12 },
  badgeOff: { color: colors.danger },
});
