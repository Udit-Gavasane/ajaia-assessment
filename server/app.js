import express from 'express';
import multer from 'multer';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { EMPTY_CONTENT, MAX_TITLE, MAX_UPLOAD_BYTES } from '../shared/schema.js';
import { checkContent } from './content.js';
import { HttpError } from './errors.js';
import { EXPORTS } from './export.js';
import { importFile } from './import.js';
import { checkPassword, hashPassword } from './passwords.js';

const COOKIE = 'session';
const SESSION_DAYS = 7;
const MAX_WRONG_PASSWORDS = 10; // per email, in 15 minutes
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const hash = (token) => createHash('sha256').update(token).digest('hex');
const readCookie = (req) => req.headers.cookie?.match(/(?:^|;\s*)session=([^;]+)/)?.[1];

const readEmail = (value) => String(value ?? '').replaceAll('\0', '').trim().toLowerCase();

function readTitle(value) {
  if (typeof value !== 'string') throw new HttpError(400, 'The title must be text.');
  const title = value.replaceAll('\0', '').trim() || 'Untitled document';
  if (title.length > MAX_TITLE) throw new HttpError(400, `The title can have ${MAX_TITLE} characters at most.`);
  return title;
}

// The app is built from a database, so the tests can hand in an empty one.
export function createApp(db) {
  const app = express();
  app.set('trust proxy', 1); // Render ends HTTPS in front of the app
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 }, defParamCharset: 'utf8' });

  // ---------- Sign-in ----------

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  // For an uptime monitor: one tiny read keeps the free database awake. The answer never holds data
  // or error details. Render's own check stays on /api/health, so a database pause does not restart the app.
  app.get('/api/health/db', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await db.query('SELECT 1 FROM users LIMIT 1');
      res.json({ ok: true });
    } catch (err) {
      console.error('Database check failed:', err.message);
      res.status(503).json({ ok: false });
    }
  });

  // For the sign-in page, open to everybody: only the demo people, never the emails of real accounts.
  app.get('/api/users', async (req, res) => {
    res.json((await db.query('SELECT id, name, email FROM users WHERE password_hash IS NULL ORDER BY id')).rows);
  });

  async function startSession(req, res, user) {
    const token = randomBytes(32).toString('base64url');
    await db.query('DELETE FROM sessions WHERE expires_at < now()');
    await db.query(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${SESSION_DAYS} days')`, [hash(token), user.id]);
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: SESSION_DAYS * 864e5 });
    res.status(201).json({ id: user.id, name: user.name, email: user.email });
  }

  app.post('/api/users', async (req, res) => {
    const name = String(req.body?.name ?? '').replaceAll('\0', '').trim();
    const email = readEmail(req.body?.email);
    const password = req.body?.password;
    if (!name || name.length > 60) throw new HttpError(400, 'Please enter a name with 60 characters at most.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new HttpError(400, 'Please enter an email address like name@example.com.');
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) throw new HttpError(400, 'The password needs at least 8 characters.');
    const { rows } = await db.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id, name, email',
      [name, email, await hashPassword(password)],
    );
    if (!rows.length) throw new HttpError(409, 'There is already an account with this email.');
    await startSession(req, res, rows[0]);
  });

  // Counts wrong passwords in memory. Enough for one small server.
  const wrong = new Map();
  function countWrong(email) {
    const now = Date.now();
    for (const [key, entry] of wrong) if (entry.until < now) wrong.delete(key);
    const entry = wrong.get(email) ?? { count: 0, until: now + 15 * 60_000 };
    wrong.set(email, { ...entry, count: entry.count + 1 });
  }

  app.post('/api/session', async (req, res) => {
    const email = readEmail(req.body?.email);
    const user = (await db.query('SELECT id, name, email, password_hash FROM users WHERE email = $1', [email])).rows[0];
    const isDemo = user && !user.password_hash;
    if (!isDemo) {
      const attempt = wrong.get(email);
      if (attempt?.count >= MAX_WRONG_PASSWORDS && attempt.until > Date.now()) throw new HttpError(429, 'Too many wrong passwords. Please try again in 15 minutes.');
      const password = typeof req.body?.password === 'string' ? req.body.password.slice(0, 200) : '';
      if (!(await checkPassword(password, user?.password_hash))) {
        countWrong(email);
        throw new HttpError(401, 'The email or the password is wrong.');
      }
      wrong.delete(email);
    }
    await startSession(req, res, user);
  });

  app.delete('/api/session', async (req, res) => {
    const token = readCookie(req);
    if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [hash(token)]);
    res.clearCookie(COOKIE).status(204).end();
  });

  // Everything below needs a signed-in user.
  app.use('/api', async (req, res, next) => {
    const token = readCookie(req);
    const user = token && (await db.query(
      'SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()',
      [hash(token)],
    )).rows[0];
    if (!user) throw new HttpError(401, 'Please sign in.');
    req.user = user;
    next();
  });

  app.get('/api/session', (req, res) => res.json(req.user));

  // Everybody with an account is one team, as in an internal tool: signed-in people can find each other.
  app.get('/api/people', async (req, res) => {
    res.json((await db.query('SELECT id, name, email FROM users WHERE id <> $1 ORDER BY lower(name), id LIMIT 500', [req.user.id])).rows);
  });

  // ---------- Access rules ----------

  // The only door to a document. Strangers get "not found", so they cannot learn that it exists.
  const RANK = { viewer: 1, editor: 2, owner: 3 };
  async function openDocument(req, needed) {
    const { rows } = UUID.test(req.params.id) ? await db.query(
      `SELECT d.id, d.title, d.content, d.version, d.updated_at AS "updatedAt", d.file_type AS "fileType",
              o.name AS "ownerName", e.name AS "updatedBy", e.id AS "updatedById",
              CASE WHEN d.owner_id = $2 THEN 'owner' ELSE s.role END AS role
       FROM documents d
       JOIN users o ON o.id = d.owner_id
       JOIN users e ON e.id = d.updated_by
       LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = $2
       WHERE d.id = $1 AND (d.owner_id = $2 OR s.user_id IS NOT NULL)`,
      [req.params.id, req.user.id],
    ) : { rows: [] };
    const doc = rows[0];
    if (!doc) throw new HttpError(404, 'This document does not exist, or it is not shared with you.');
    if (RANK[doc.role] < RANK[needed]) {
      throw new HttpError(403, needed === 'owner' ? 'Only the owner can do this.' : 'You can view this document, but not change it.');
    }
    return doc;
  }

  const listShares = async (id) => (await db.query(
    'SELECT u.id, u.name, u.email, s.role FROM shares s JOIN users u ON u.id = s.user_id WHERE s.document_id = $1 ORDER BY u.name',
    [id],
  )).rows;

  async function insertDocument(user, title, content, fileType = null) {
    return (await db.query(
      'INSERT INTO documents (owner_id, updated_by, title, content, file_type) VALUES ($1, $1, $2, $3::jsonb, $4) RETURNING id, title',
      [user.id, title, checkContent(content), fileType],
    )).rows[0];
  }

  // ---------- Documents ----------

  app.get('/api/documents', async (req, res) => {
    const { rows } = await db.query(
      `SELECT d.id, d.title, d.updated_at AS "updatedAt", d.file_type AS "fileType",
              d.updated_at > d.added_at AS changed, o.name AS "ownerName", e.name AS "updatedBy", e.id AS "updatedById",
              CASE WHEN d.owner_id = $1 THEN 'owner' ELSE s.role END AS role,
              (SELECT count(*)::int FROM shares x WHERE x.document_id = d.id) AS "shareCount"
       FROM documents d
       JOIN users o ON o.id = d.owner_id
       JOIN users e ON e.id = d.updated_by
       LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = $1
       WHERE d.owner_id = $1 OR s.user_id IS NOT NULL
       ORDER BY d.updated_at DESC`,
      [req.user.id],
    );
    res.json({ owned: rows.filter((d) => d.role === 'owner'), shared: rows.filter((d) => d.role !== 'owner') });
  });

  app.post('/api/documents', async (req, res) => {
    const title = readTitle(req.body?.title ?? '');
    res.status(201).json(await insertDocument(req.user, title, req.body?.content ?? EMPTY_CONTENT));
  });

  app.post('/api/documents/import', upload.single('file'), async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Please choose a file.');
    const { title, fileType, content } = await importFile(req.file.originalname, req.file.buffer);
    const { rows } = await db.query(
      'SELECT id, title, file_type AS "fileType" FROM documents WHERE owner_id = $1 AND file_type = $2 ORDER BY updated_at DESC',
      [req.user.id, fileType],
    );
    const names = new Map(rows.toReversed().map((d) => [d.title.toLowerCase(), d])); // the newest one wins
    const existing = names.get(title.toLowerCase());
    if (!existing) return res.status(201).json(await insertDocument(req.user, title, content, fileType));

    // The user already has this file. Without a decision nothing is stored, and the page asks.
    if (req.query.existing === 'replace') {
      // The document stays the same one, so the people it is shared with keep their access.
      await db.query(
        'UPDATE documents SET content = $2::jsonb, version = version + 1, updated_by = $3, updated_at = now(), added_at = now() WHERE id = $1',
        [existing.id, checkContent(content), req.user.id],
      );
      return res.json({ id: existing.id, title: existing.title });
    }
    if (req.query.existing === 'copy') {
      let number = 2;
      const numbered = () => `${title.slice(0, MAX_TITLE - 8)} (${number})`;
      while (names.has(numbered().toLowerCase())) number += 1;
      return res.status(201).json(await insertDocument(req.user, numbered(), content, fileType));
    }
    throw new HttpError(409, `You already have ${existing.title}.${fileType}.`, { existing });
  });

  app.get('/api/documents/:id', async (req, res) => {
    const doc = await openDocument(req, 'viewer');
    // An open page asks every few seconds. It gets the text again only if there is a newer version.
    if (Number(req.query.since) === doc.version) delete doc.content;
    res.json({ ...doc, shares: doc.role === 'owner' ? await listShares(doc.id) : [] });
  });

  app.get('/api/documents/:id/download', async (req, res) => {
    const doc = await openDocument(req, 'viewer');
    const type = String(req.query.as);
    if (!Object.hasOwn(EXPORTS, type)) throw new HttpError(400, 'Please choose md, docx or txt.');
    const file = await EXPORTS[type].write(doc);
    res.attachment(`${doc.title.replace(/[\\/:*?"<>|\s]+/g, ' ')}.${type}`).type(EXPORTS[type].mime).send(file);
  });

  app.patch('/api/documents/:id', async (req, res) => {
    const doc = await openDocument(req, 'editor');
    const { title, content, version } = req.body ?? {};
    if (title === undefined && content === undefined) throw new HttpError(400, 'There is nothing to save.');
    const newTitle = title === undefined ? null : readTitle(title);

    if (content === undefined) {
      await db.query('UPDATE documents SET title = $2, updated_by = $3, updated_at = now() WHERE id = $1', [doc.id, newTitle, req.user.id]);
      return res.json({ title: newTitle, version: doc.version });
    }

    const json = checkContent(content);

    // Saves only if nobody else saved since this browser loaded the document. The check sits inside
    // the UPDATE itself, so two saves at the same moment cannot both win.
    if (!Number.isInteger(version)) throw new HttpError(400, 'The version number is missing.');
    const { rows } = await db.query(
      `UPDATE documents SET title = coalesce($5, title), content = $3::jsonb, version = version + 1, updated_by = $4, updated_at = now()
       WHERE id = $1 AND version = $2 RETURNING title, version`,
      [doc.id, version, json, req.user.id, newTitle],
    );
    if (!rows.length) {
      // The same text is already there: this is a repeated save whose first answer got lost on the way.
      const same = await db.query('SELECT title, version FROM documents WHERE id = $1 AND content = $2::jsonb', [doc.id, json]);
      if (same.rows.length) return res.json(same.rows[0]);
      const latest = await openDocument(req, 'editor');
      throw new HttpError(409, `${latest.updatedBy} changed this document in the meantime.`, { version: latest.version });
    }
    res.json(rows[0]);
  });

  app.delete('/api/documents/:id', async (req, res) => {
    const doc = await openDocument(req, 'owner');
    await db.query('DELETE FROM documents WHERE id = $1', [doc.id]);
    res.status(204).end();
  });

  // ---------- Sharing ----------

  app.put('/api/documents/:id/shares', async (req, res) => {
    const doc = await openDocument(req, 'owner');
    const email = readEmail(req.body?.email);
    const role = req.body?.role;
    if (!['viewer', 'editor'].includes(role)) throw new HttpError(400, 'Please choose "viewer" or "editor".');
    if (!email) throw new HttpError(400, 'Please enter an email address.');
    if (email === req.user.email) throw new HttpError(400, 'You already own this document.');
    const person = (await db.query('SELECT id FROM users WHERE email = $1', [email])).rows[0];
    if (!person) throw new HttpError(404, `There is no user with the email ${email}. This person needs an account first.`);
    await db.query(
      'INSERT INTO shares (document_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT (document_id, user_id) DO UPDATE SET role = excluded.role',
      [doc.id, person.id, role],
    );
    res.json(await listShares(doc.id));
  });

  app.delete('/api/documents/:id/shares/:userId', async (req, res) => {
    const doc = await openDocument(req, 'owner');
    const userId = Number(req.params.userId);
    if (!Number.isInteger(userId) || userId < 1 || userId > 2 ** 31 - 1) throw new HttpError(400, 'This user does not exist.');
    await db.query('DELETE FROM shares WHERE document_id = $1 AND user_id = $2', [doc.id, userId]);
    res.json(await listShares(doc.id));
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
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...err.extra });
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'This file is too big. The limit is 2 MB.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'This document is too long to save.' });
    if (err instanceof multer.MulterError || (err.status >= 400 && err.status < 500)) return res.status(400).json({ error: 'The request could not be read.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return app;
}
