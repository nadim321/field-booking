exports.up = async c => {
  const pg = c.isPostgres === true;
  const timestamp = pg ? 'TIMESTAMPTZ' : 'DATETIME';
  const staffId = pg ? 'BIGINT' : 'BIGINT UNSIGNED';

  const columns = pg
    ? (await c.query("SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'bookings'"))[0]
    : (await c.query('SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ?', ['bookings']))[0];
  const has = name => columns.some(row => row.column_name === name);

  if (!has('checked_in_at')) await c.query(`ALTER TABLE bookings ADD COLUMN checked_in_at ${timestamp} NULL`);
  if (!has('checked_in_by')) await c.query(`ALTER TABLE bookings ADD COLUMN checked_in_by ${staffId} NULL`);
};
