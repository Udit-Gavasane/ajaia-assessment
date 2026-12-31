import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

// scrypt is built into Node and made to be slow, so stolen hashes are hard to guess.
const derive = promisify(scrypt);

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await derive(password, salt, 64)).toString('hex')}`;
}

// Without a stored hash it still does the same work, so the time does not tell whether an email exists.
export async function checkPassword(password, stored) {
  const [salt, expected] = (stored ?? `none:${'0'.repeat(128)}`).split(':');
  const actual = await derive(password, salt, 64);
  return timingSafeEqual(actual, Buffer.from(expected, 'hex')) && Boolean(stored);
}
