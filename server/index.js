import { createApp } from './app.js';
import { openDb } from './db.js';

// "npm run dev" passes a fixed port, because the page expects the server there.
const port = Number(process.argv[2] || process.env.PORT) || 3180;
const url = process.env.DATABASE_URL;
// Render deletes local files when it restarts, so documents would vanish without a word. Refuse instead.
if (process.env.RENDER && !url) throw new Error('DATABASE_URL is missing. Add it in the Render settings.');

const db = await openDb({ url, dir: 'data/pg' });
createApp(db).listen(port, () => console.log(`Server on http://localhost:${port} (${url ? 'Postgres' : 'local PGlite'})`));
