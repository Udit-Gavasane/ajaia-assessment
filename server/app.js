import express from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const toItem = (row) => ({ id: row.id, title: row.title, done: row.done === 1, createdAt: row.created_at });

// The app is built from a database, so the tests can hand in an empty one.
export function createApp(db) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.get('/api/items', (req, res) => {
    res.json(db.prepare('SELECT * FROM items ORDER BY id DESC').all().map(toItem));
  });

  app.post('/api/items', (req, res) => {
    const title = String(req.body?.title ?? '').trim();
    if (!title) return res.status(400).json({ error: 'Please enter a title.' });
    if (title.length > 200) return res.status(400).json({ error: 'The title can have 200 characters at most.' });
    const row = db.prepare('INSERT INTO items (title) VALUES (?) RETURNING *').get(title);
    res.status(201).json(toItem(row));
  });

  app.patch('/api/items/:id', (req, res) => {
    if (typeof req.body?.done !== 'boolean') return res.status(400).json({ error: '"done" must be true or false.' });
    const row = db.prepare('UPDATE items SET done = ? WHERE id = ? RETURNING *').get(req.body.done ? 1 : 0, Number(req.params.id));
    if (!row) return res.status(404).json({ error: 'This item does not exist.' });
    res.json(toItem(row));
  });

  app.delete('/api/items/:id', (req, res) => {
    const { changes } = db.prepare('DELETE FROM items WHERE id = ?').run(Number(req.params.id));
    if (!changes) return res.status(404).json({ error: 'This item does not exist.' });
    res.status(204).end();
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown address.' }));

  // After "npm run build" the same server also delivers the page.
  const dist = resolve('dist');
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get('/{*path}', (req, res) => res.sendFile(resolve(dist, 'index.html')));
  }

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'Something went wrong on the server.' : 'The request could not be read.' });
  });

  return app;
}
