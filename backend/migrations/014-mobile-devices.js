exports.up = async c => {
  const pg = c.isPostgres === true;
  const engine = pg ? '' : ' ENGINE=InnoDB';
  const id = pg ? 'BIGSERIAL' : 'BIGINT UNSIGNED AUTO_INCREMENT';
  const timestamp = pg ? 'TIMESTAMPTZ' : 'DATETIME';
  const subjectId = pg ? 'BIGINT' : 'BIGINT UNSIGNED';

  // One Expo push token per device. subject_type is 'customer' or 'staff';
  // subject_id is the customers.id / users.id from the owning database.
  await c.query(`CREATE TABLE IF NOT EXISTS mobile_device_tokens (
    id ${id} PRIMARY KEY,
    subject_type VARCHAR(10) NOT NULL,
    subject_id ${subjectId} NULL,
    expo_push_token VARCHAR(255) NOT NULL,
    platform VARCHAR(10) NOT NULL,
    created_at ${timestamp} NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at ${timestamp} NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (expo_push_token)
  )${engine}`);

  const indexName = 'ix_mobile_device_subject';
  if (pg) {
    await c.query(`CREATE INDEX IF NOT EXISTS ${indexName} ON mobile_device_tokens(subject_type, subject_id)`);
  } else {
    const [indexes] = await c.query('SHOW INDEX FROM mobile_device_tokens');
    if (!indexes.some(index => index.Key_name === indexName)) {
      await c.query(`ALTER TABLE mobile_device_tokens ADD INDEX ${indexName} (subject_type, subject_id)`);
    }
  }
};
