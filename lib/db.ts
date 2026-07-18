import { createClient } from '@libsql/client';

const tursoUrl = process.env.TURSO_URL;
const tursoToken = process.env.TURSO_TOKEN;

if (!tursoUrl) {
  throw new Error('TURSO_URL environment variable is not defined');
}

if (!tursoToken) {
  throw new Error('TURSO_TOKEN environment variable is not defined');
}

export const db = createClient({
  url: tursoUrl,
  authToken: tursoToken,
});

export default db;
