/**
 * CivicConnect — Password Hashing (scrypt), JWT (HMAC-SHA256) & RBAC Middleware
 *
 * Uses Node.js built-in `node:crypto` — no external jsonwebtoken/bcrypt needed.
 */

const crypto = require('node:crypto');
const CONFIG = require('../config');
const { sendError } = require('../utils/http');

function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(plainPassword, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(plainPassword, salt, keyBuf.length);
    return keyBuf.length === derivedBuf.length && crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8');
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str) {
  let padded = str.replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4) padded += '=';
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signJwt(payload, expiresInSeconds = CONFIG.JWT_EXPIRES_IN_SECONDS) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSeconds
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const signature = crypto
    .createHmac('sha256', CONFIG.JWT_SECRET)
    .update(signingInput)
    .digest();

  return `${signingInput}.${base64UrlEncode(signature)}`;
}

function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, encodedSig] = parts;
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', CONFIG.JWT_SECRET).update(signingInput).digest()
  );

  const a = Buffer.from(encodedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(encodedPayload));
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

/**
 * Resolves the authenticated user from DB using JWT token (or returns null if guest).
 */
function getAuthenticatedUser(req, db) {
  const token = extractBearerToken(req);
  if (!token) return null;

  const payload = verifyJwt(token);
  if (!payload || !payload.sub) return null;

  const user = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.phone_number, u.role, u.department_id,
           u.is_active, u.created_at,
           d.name AS department_name, d.code AS department_code
    FROM users u
    LEFT JOIN departments d ON d.id = u.department_id
    WHERE u.id = ?
  `).get(Number(payload.sub));

  if (!user || !user.is_active) return null;

  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone_number,
    role: user.role,
    departmentId: user.department_id,
    departmentName: user.department_name || null,
    departmentCode: user.department_code || null,
    createdAt: user.created_at
  };
}

/**
 * Ensures request has a valid logged-in user; sends 401 otherwise.
 */
function requireAuth(req, res, db) {
  const user = getAuthenticatedUser(req, db);
  if (!user) {
    sendError(res, 401, 'Authentication required. Kripya pehle login karein.');
    return null;
  }
  return user;
}

/**
 * Ensures logged-in user holds one of the allowed roles; sends 403 otherwise.
 */
function requireRole(req, res, db, allowedRoles) {
  const user = requireAuth(req, res, db);
  if (!user) return null;
  if (!allowedRoles.includes(user.role)) {
    sendError(res, 403, 'Access denied. Aapke account ko is action ki permission nahi hai.');
    return null;
  }
  return user;
}

module.exports = {
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  getAuthenticatedUser,
  requireAuth,
  requireRole
};
