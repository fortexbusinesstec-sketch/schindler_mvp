import { createClient } from '@libsql/client';

const tursoUrl = process.env.TURSO_URL || process.env.TURSO_DATABASE_URL || 'file:local.db';
const tursoToken = process.env.TURSO_TOKEN || process.env.TURSO_AUTH_TOKEN || '';

export const db = createClient({
  url: tursoUrl,
  authToken: tursoToken,
});

export default db;
