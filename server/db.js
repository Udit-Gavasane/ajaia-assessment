import { mkdirSync } from 'node:fs';
import { seed } from './seed.js';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL
  );
  -- Empty for the demo people: they sign in with one click. Everybody else has a password.
  ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
  );
  CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    content JSONB NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    updated_by INTEGER NOT NULL REFERENCES users(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  -- Added later, so databases that already exist get them too.
  -- file_type: 'md', 'txt', 'docx', or empty for a document written here.
  -- added_at: when it was created or uploaded. If updated_at is later, somebody changed it since.
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS file_type TEXT;
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS added_at TIMESTAMPTZ;
  UPDATE documents SET added_at = updated_at WHERE added_at IS NULL;
  ALTER TABLE documents ALTER COLUMN added_at SET DEFAULT now();
  CREATE INDEX IF NOT EXISTS documents_owner ON documents(owner_id);
  CREATE TABLE IF NOT EXISTS shares (
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('viewer', 'editor')),
    PRIMARY KEY (document_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS shares_user ON shares(user_id);

  -- Supabase can offer every table through its own web address. With row level security on and no
  -- rules, that way in is closed. This server owns the tables, so it is not affected.
  ALTER TABLE users ENABLE ROW LEVEL SECURITY;
  ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
  ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
  ALTER TABLE shares ENABLE ROW LEVEL SECURITY;
`;

// Node's own error for a broken address prints the whole address, password included. This one does not.
function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    throw new Error('DATABASE_URL is not a valid address. Symbols such as / # @ in the password must be percent-encoded.');
  }
}

// Online: a real Postgres (DATABASE_URL). On a laptop and in the tests: PGlite, the same Postgres
// running inside Node, so nothing has to be installed. Both speak the same SQL.
export async function openDb({ url, dir } = {}) {
  let db;
  if (url) {
    const { default: pg } = await import('pg');
    // Always encrypted, except on this computer. Supabase signs its certificate itself, so it is not
    // checked against the public list. An "sslmode" in the address overrides this.
    const ssl = ['localhost', '127.0.0.1'].includes(hostOf(url)) ? false : { rejectUnauthorized: false };
    const pool = new pg.Pool({ connectionString: url, ssl, max: 5, connectionTimeoutMillis: 15_000 });
    // The hosted database closes idle connections. Without this line that would stop the server.
    pool.on('error', (err) => console.error('Idle database connection closed:', err.message));
    db = { query: (sql, params) => pool.query(sql, params), exec: (sql) => pool.query(sql), close: () => pool.end() };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    if (dir) mkdirSync(dir, { recursive: true });
    const lite = await PGlite.create(dir);
    db = { query: (sql, params) => lite.query(sql, params), exec: (sql) => lite.exec(sql), close: () => lite.close() };
  }
  await db.exec(SCHEMA);
  await seed(db);
  return db;
}
