// Ready-made people, so sharing can be tried without signing up.
export const DEMO_USERS = [
  { email: 'asha@example.com', name: 'Asha Patel' },
  { email: 'ben@example.com', name: 'Ben Carter' },
  { email: 'chloe@example.com', name: 'Chloe Martin' },
];

const text = (value, ...marks) => ({ type: 'text', text: value, marks: marks.map((type) => ({ type })) });
const p = (...content) => ({ type: 'paragraph', content });
const h = (level, value) => ({ type: 'heading', attrs: { level }, content: [text(value)] });
const list = (type, ...items) => ({ type, content: items.map((item) => ({ type: 'listItem', content: [p(text(item))] })) });

const LAUNCH_PLAN = {
  type: 'doc',
  content: [
    h(1, 'Launch plan'),
    p(text('Goal: ', 'bold'), text('ship the new onboarding to every customer by the end of the quarter.')),
    h(2, 'This week'),
    list('orderedList', 'Finish the welcome email', 'Test the sign-up on a phone', 'Agree on the launch date'),
    h(2, 'Open questions'),
    list('bulletList', 'Who answers support questions on launch day?', 'Do we need a help page in Spanish?'),
  ],
};
const HANDBOOK = {
  type: 'doc',
  content: [
    h(1, 'Team handbook'),
    p(text('This document is shared as '), text('view only', 'bold'), text('. You can read it, but only its owner can change it.')),
    list('bulletList', 'Write decisions down', 'Keep meetings under 30 minutes', 'Ask early'),
  ],
};

// Runs at every start and only fills an empty database.
export async function seed(db) {
  if ((await db.query('SELECT 1 FROM users LIMIT 1')).rows.length) return;
  const ids = [];
  for (const { email, name } of DEMO_USERS) {
    ids.push((await db.query('INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id', [email, name])).rows[0].id);
  }
  const [asha, ben, chloe] = ids;
  const add = async (owner, title, content, shares) => {
    const { rows } = await db.query(
      'INSERT INTO documents (owner_id, updated_by, title, content) VALUES ($1, $1, $2, $3::jsonb) RETURNING id',
      [owner, title, JSON.stringify(content)],
    );
    for (const [user, role] of shares) {
      await db.query('INSERT INTO shares (document_id, user_id, role) VALUES ($1, $2, $3)', [rows[0].id, user, role]);
    }
  };
  await add(asha, 'Launch plan', LAUNCH_PLAN, [[ben, 'editor']]);
  await add(ben, 'Team handbook', HANDBOOK, [[asha, 'viewer'], [chloe, 'viewer']]);
}
