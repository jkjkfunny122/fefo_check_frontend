const crypto = require('crypto');

const SCRYPT_PREFIX = 'scrypt$';
const KEY_LENGTH = 64;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, KEY_LENGTH).toString('hex');
  return `${SCRYPT_PREFIX}${salt}$${hash}`;
}

// Legacy rows store an unsalted SHA-256 hex digest (see scripts/bootstrap-admin.js).
function verifyPassword(password, stored) {
  if (!password || typeof stored !== 'string') return false;

  if (stored.startsWith(SCRYPT_PREFIX)) {
    const [, salt, hash] = stored.split('$');
    if (!salt || !hash) return false;
    const expected = Buffer.from(hash, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    return expected.length > 0 && crypto.timingSafeEqual(expected, actual);
  }

  const legacy = crypto.createHash('sha256').update(password).digest('hex');
  return legacy.length === stored.length && crypto.timingSafeEqual(Buffer.from(legacy), Buffer.from(stored));
}

function needsRehash(stored) {
  return !String(stored).startsWith(SCRYPT_PREFIX);
}

module.exports = { hashPassword, verifyPassword, needsRehash };
