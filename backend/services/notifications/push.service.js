const db = require('../../database');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const SUBJECT_TYPES = ['customer', 'staff'];

function enabled() {
  return process.env.EXPO_PUSH_ENABLED === 'true';
}

/** Register or refresh one Expo push token for a signed-in user. */
async function register(subject, input) {
  const token = String(input?.expo_push_token || '').trim();
  const platform = String(input?.platform || '').trim();
  if (!/^ExpoPushToken\[/.test(token) || token.length > 255) throw Object.assign(new Error('Invalid push token'), { status: 400 });
  if (!['ios', 'android'].includes(platform)) throw Object.assign(new Error('Invalid platform'), { status: 400 });
  if (!SUBJECT_TYPES.includes(subject.type) || !Number.isSafeInteger(Number(subject.id))) {
    throw Object.assign(new Error('Invalid account'), { status: 403 });
  }
  const connection = await db.promiseConnection();
  try {
    if (connection.isPostgres) {
      await connection.query(
        `INSERT INTO mobile_device_tokens (subject_type, subject_id, expo_push_token, platform, updated_at)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT (expo_push_token) DO UPDATE SET
           subject_type=EXCLUDED.subject_type, subject_id=EXCLUDED.subject_id,
           platform=EXCLUDED.platform, updated_at=CURRENT_TIMESTAMP`,
        [subject.type, Number(subject.id), token, platform],
      );
    } else {
      await connection.query(
        `INSERT INTO mobile_device_tokens (subject_type, subject_id, expo_push_token, platform, updated_at)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE subject_type=VALUES(subject_type), subject_id=VALUES(subject_id),
           platform=VALUES(platform), updated_at=CURRENT_TIMESTAMP`,
        [subject.type, Number(subject.id), token, platform],
      );
    }
  } finally {
    connection.release();
  }
  return { registered: true };
}

async function tokensFor(subject) {
  const connection = await db.promiseConnection();
  try {
    const [rows] = await connection.query(
      'SELECT expo_push_token FROM mobile_device_tokens WHERE subject_type=? AND subject_id=?',
      [subject.type, Number(subject.id)],
    );
    return rows.map((row) => row.expo_push_token);
  } catch {
    return [];
  } finally {
    connection.release();
  }
}

async function allStaffTokens() {
  const connection = await db.promiseConnection();
  try {
    const [rows] = await connection.query("SELECT expo_push_token FROM mobile_device_tokens WHERE subject_type='staff'");
    return rows.map((row) => row.expo_push_token);
  } catch {
    return [];
  } finally {
    connection.release();
  }
}

async function deliver(tokens, message) {
  if (!enabled() || tokens.length === 0) return { sent: 0 };
  let sent = 0;
  for (let index = 0; index < tokens.length; index += 100) {
    const batch = tokens.slice(index, index + 100).map((to) => ({
      to,
      title: message.title,
      body: message.body,
      data: message.data || {},
      sound: 'default',
    }));
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(batch),
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) sent += batch.length;
    } catch {
      // Push is best-effort — never fail a booking/payment because of it.
    }
  }
  return { sent };
}

async function notify(subject, message) {
  return deliver(await tokensFor(subject), message);
}

async function notifyStaff(message) {
  return deliver(await allStaffTokens(), message);
}

/** Resolve a customer by the phone variants used elsewhere in the app. */
async function notifyCustomerByPhone(phone, message) {
  const digits = String(phone || '').replace(/\D/g, '');
  const local = digits.length >= 11 ? digits.slice(-11) : '';
  if (!local) return { sent: 0 };
  const variants = [`+88${local}`, `880${local}`, local, `88${local.slice(1)}`];
  const connection = await db.promiseConnection();
  let customerId;
  try {
    const [rows] = await connection.query('SELECT id FROM customers WHERE phone_e164 IN (?, ?, ?, ?) ORDER BY id DESC LIMIT 1', variants);
    customerId = rows[0]?.id;
  } catch {
    customerId = null;
  } finally {
    connection.release();
  }
  if (!customerId) return { sent: 0 };
  return notify({ type: 'customer', id: customerId }, message);
}

module.exports = { register, notify, notifyStaff, notifyCustomerByPhone, enabled };
