import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { createAdmin, deleteAdmin, getAdmins, updateAdmin } from '../../api/admin';
import type { AdminAccount } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { errorMessage } from '../../lib/http';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { Screen } from '../../shared/components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../shared/components/StateViews';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing } from '../../theme/tokens';

import { useThemedStyles } from '../../theme/ThemeProvider';
const ROLES = ['owner', 'manager', 'staff'] as const;

export default function TeamAccessScreen() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();
  const canManage = session?.role === 'staff' && ['admin', 'owner'].includes(session.staff.role);
  const [items, setItems] = useState<AdminAccount[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<AdminAccount | 'new' | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<(typeof ROLES)[number]>('staff');

  const load = useCallback(async (quiet = false) => {
    if (session?.role !== 'staff' || !canManage) { setLoading(false); return; }
    if (!quiet) setLoading(true);
    setError(null);
    try { setItems(await getAdmins(session.token)); }
    catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  }, [session, canManage]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  function startCreate() {
    setEditing('new'); setUsername(''); setPassword(''); setRole('staff'); setError(null); setNotice(null);
  }

  function startEdit(account: AdminAccount) {
    setEditing(account); setUsername(account.username); setPassword('');
    setRole((['owner', 'manager', 'staff'].includes(account.role) ? account.role : 'staff') as (typeof ROLES)[number]);
    setError(null); setNotice(null);
  }

  async function save() {
    if (session?.role !== 'staff' || !editing) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = editing === 'new'
        ? await createAdmin(session.token, { username: username.trim(), password, role })
        : await updateAdmin(session.token, editing.id, {
            username: username.trim(), role, ...(password ? { password } : {}),
          });
      if ('reauthentication_required' in result && result.reauthentication_required) {
        setNotice(t('reauthRequired'));
      } else {
        setNotice(t('saved'));
      }
      setEditing(null);
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  async function remove(account: AdminAccount) {
    if (session?.role !== 'staff') return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await deleteAdmin(session.token, account.id);
      setNotice(t('saved'));
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  if (!canManage) return <Screen><EmptyView message={t('managerOnly')} /></Screen>;

  return (
    <Screen onRefresh={() => load(true)}>
      <Text style={styles.heading}>{t('teamAccess')}</Text>
      {!!notice && <Text style={styles.notice}>{notice}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}
      <Button title={t('addAccount')} onPress={startCreate} />

      {editing && (
        <View style={styles.card}>
          <Text style={styles.strong}>{editing === 'new' ? t('addAccount') : `${t('edit')}: ${editing.username}`}</Text>
          <Field label={t('username')} value={username} onChangeText={setUsername} autoCorrect={false} />
          <Field label={editing === 'new' ? t('password') : t('newPasswordOptional')} value={password} onChangeText={setPassword} secureTextEntry />
          <Text style={styles.label}>{t('role')}</Text>
          <View style={styles.row}>
            {ROLES.map((item) => (
              <Button key={item} title={item} variant={role === item ? 'primary' : 'secondary'} onPress={() => setRole(item)} />
            ))}
          </View>
          <View style={styles.row}>
            <Button title={t('save')} onPress={save} loading={busy} disabled={!username.trim() || (editing === 'new' && !password)} />
            <Button title={t('cancel')} variant="secondary" onPress={() => setEditing(null)} />
          </View>
        </View>
      )}

      {loading && <LoadingView />}
      {!loading && error && !items && <ErrorView message={error} onRetry={() => void load()} />}
      {!loading && items?.length === 0 && <EmptyView message={t('noData')} />}
      {!loading && items?.map((account) => (
        <View key={account.id} style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.strong}>{account.username}</Text>
            <Text style={styles.badge}>{account.role}</Text>
          </View>
          <Text style={styles.meta}>ID: {account.id}</Text>
          <View style={styles.row}>
            <Button title={t('edit')} variant="secondary" onPress={() => startEdit(account)} />
            <Button title={t('delete')} variant="danger" onPress={() => void remove(account)} loading={busy} />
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
  badge: { color: colors.primary, fontWeight: '700', fontSize: 12 },
});
