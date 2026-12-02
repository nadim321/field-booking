/** Format a number as Bangladeshi taka using integer-safe rounding. */
export function formatBdt(value: number | string | null | undefined): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return '৳0';
  return `৳${amount.toLocaleString('en-BD', { maximumFractionDigits: 2 })}`;
}

/** Current date in Asia/Dhaka as YYYY-MM-DD. */
export function dhakaDate(offsetDays = 0): string {
  const now = new Date(Date.now() + offsetDays * 86400000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Human readable date, e.g. "Thu, 02 Dec 2026". */
export function displayDate(date: string): string {
  // MySQL DATE comes as YYYY-MM-DD, but some rows arrive as ISO timestamps.
  const normalized = String(date || '').slice(0, 10);
  const parsed = new Date(`${normalized}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return normalized || date;
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

/** "18:00" -> "6:00 PM" */
export function displayTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return time;
  const period = hours >= 12 ? 'PM' : 'AM';
  const hour = hours % 12 || 12;
  return `${hour}:${String(minutes).padStart(2, '0')} ${period}`;
}

export function timeRange(start: string, end: string): string {
  return `${displayTime(start)} – ${displayTime(end)}`;
}

/** ISO timestamp -> short local date and time, e.g. "02 Dec 08:12 PM". */
export function displayDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(parsed);
}

/** Shift a YYYY-MM-DD date by whole days (calendar helpers). */
export function shiftDate(date: string, days: number): string {
  const time = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(time)) return date;
  return new Date(time + days * 86400000).toISOString().slice(0, 10);
}

/** Monday-based week start for a YYYY-MM-DD date. */
export function weekStart(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return shiftDate(date, -(day === 0 ? 6 : day - 1));
}
