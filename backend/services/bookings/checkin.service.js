/**
 * QR check-in
 * -----------
 * The customer app asks for a short-lived signed token for one of its own
 * bookings. Staff scan the QR code (or paste the token) and the token is
 * verified before the booking is marked as checked in — no public write
 * endpoint and no trust in a raw booking ID from the scanner.
 */

const jwt = require('jsonwebtoken');
const db = require('../../database');
const { jwtSecret } = require('../../config/env');

const TOKEN_TTL_DAYS = 30;

function issueToken(bookingId, customerId) {
  return jwt.sign(
    { kind: 'booking-check-in', booking_id: Number(bookingId), customer_id: Number(customerId) },
    jwtSecret,
    { expiresIn: `${TOKEN_TTL_DAYS}d` },
  );
}

async function checkIn(token, staffId) {
  let payload;
  try {
    payload = jwt.verify(String(token || ''), jwtSecret);
  } catch {
    const error = new Error('This QR code is invalid or has expired. Ask the customer to open the booking again.');
    error.status = 400;
    throw error;
  }
  if (payload.kind !== 'booking-check-in' || !Number.isSafeInteger(Number(payload.booking_id))) {
    const error = new Error('This QR code is not a booking check-in code.');
    error.status = 400;
    throw error;
  }
  const bookingId = Number(payload.booking_id);

  const booking = await new Promise((resolve, reject) => {
    db.get(
      `SELECT b.id, b.status, b.checked_in_at FROM bookings b WHERE b.id = ?`,
      [bookingId],
      (err, row) => err ? reject(err) : resolve(row),
    );
  });
  if (!booking) {
    const error = new Error('Booking not found.');
    error.status = 404;
    throw error;
  }
  if (booking.status !== 'approved') {
    const error = new Error('Only approved bookings can be checked in.');
    error.status = 409;
    throw error;
  }
  if (booking.checked_in_at) {
    return { booking_id: bookingId, checked_in_at: booking.checked_in_at, already_checked_in: true };
  }

  await new Promise((resolve, reject) => {
    db.run(
      'UPDATE bookings SET checked_in_at = CURRENT_TIMESTAMP, checked_in_by = ? WHERE id = ? AND checked_in_at IS NULL',
      [staffId, bookingId],
      err => err ? reject(err) : resolve(),
    );
  });
  const updated = await new Promise((resolve, reject) => {
    db.get('SELECT checked_in_at FROM bookings WHERE id = ?', [bookingId], (err, row) => err ? reject(err) : resolve(row));
  });
  return { booking_id: bookingId, checked_in_at: updated.checked_in_at, already_checked_in: false };
}

module.exports = { issueToken, checkIn, TOKEN_TTL_DAYS };
