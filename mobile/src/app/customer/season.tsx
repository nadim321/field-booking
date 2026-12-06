import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { createSeasonBooking } from '../../api/customer';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { dhakaDate } from '../../lib/format';
import { errorMessage } from '../../lib/http';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { Screen } from '../../shared/components/Screen';
import type { Palette } from '../../theme/tokens';

import { useThemedStyles } from '../../theme/ThemeProvider';
export default function SeasonBooking() {
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { t } = useI18n();
  const [slotId, setSlotId] = useState('');
  const [startDate, setStartDate] = useState(dhakaDate(1));
  const [endDate, setEndDate] = useState(dhakaDate(29));
  const [name, setName] = useState('');
  const [phone, setPhone] = useState(session?.role === 'customer' ? session.customer.phone : '');
  const [team, setTeam] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit() {
    if (session?.role !== 'customer') return;
    setBusy(true);
    setError(null);
    try {
      await createSeasonBooking(session.token, {
        slot_id: Number(slotId),
        start_date: startDate,
        end_date: endDate,
        customer_name: name.trim(),
        customer_phone: phone.trim(),
        team_name: team.trim() || undefined,
      });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text style={styles.heading}>{t('seasonTitle')}</Text>
      <Text style={styles.notice}>{t('seasonNotice')}</Text>
      <Field label="Slot ID" value={slotId} onChangeText={setSlotId} keyboardType="number-pad" />
      <Field label={t('startDate')} value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" />
      <Field label={t('endDate')} value={endDate} onChangeText={setEndDate} placeholder="YYYY-MM-DD" />
      <Field label={t('customerName')} value={name} onChangeText={setName} />
      <Field label={t('phoneLabel')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field label={t('teamName')} value={team} onChangeText={setTeam} />
      {error && <Text style={styles.error}>{error}</Text>}
      {done && <Text style={styles.done}>{t('requestSent')}</Text>}
      <Button
        title={t('requestSeason')}
        onPress={submit}
        loading={busy}
        disabled={!slotId || !name.trim() || !phone.trim()}
      />
      <Button title={t('back')} variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '800', color: colors.text },
  notice: { color: colors.muted },
  error: { color: colors.danger },
  done: { color: colors.primaryDark, fontWeight: '700' },
});
