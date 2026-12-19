// Storage backend. On the phone every app's data lives in an on-device SQLite
// database (a simple key/value table, one row per app). In a browser preview
// it falls back to localStorage so the UI still works.
import { isNative } from './platform.js';

const LS_PREFIX = 'assist.';

const localBackend = {
  name: 'local',
  async get(key) {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw == null ? undefined : JSON.parse(raw);
  },
  async set(key, value) {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
  },
};

async function createSqliteBackend() {
  const { CapacitorSQLite, SQLiteConnection } = await import('@capacitor-community/sqlite');
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  const exists = (await sqlite.isConnection('assist', false)).result;
  const db = exists
    ? await sqlite.retrieveConnection('assist', false)
    : await sqlite.createConnection('assist', false, 'no-encryption', 1, false);
  await db.open();
  await db.execute(
    'CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);'
  );
  return {
    name: 'sqlite',
    async get(key) {
      const res = await db.query('SELECT value FROM kv WHERE key = ?;', [key]);
      const row = res.values && res.values[0];
      return row ? JSON.parse(row.value) : undefined;
    },
    async set(key, value) {
      await db.run('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?);', [
        key,
        JSON.stringify(value),
      ]);
    },
  };
}

export async function openBackend() {
  if (isNative()) {
    try {
      return await createSqliteBackend();
    } catch (err) {
      console.error('SQLite unavailable, falling back to local storage', err);
    }
  }
  return localBackend;
}
