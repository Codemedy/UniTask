/* UniTask server — index.js
 * One process, no npm dependencies (Node 22.13+):
 *   - serves the front-end (index.html, assets/)
 *   - JSON API under /api: accounts (register / login / logout) and data sync
 *   - stores everything in SQLite (data/unitask.db) via node:sqlite
 * Sessions are random tokens sent as "Authorization: Bearer …".
 * Usage: npm start   (PORT and UNITASK_DB environment variables are optional)
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { open, BadRequest } = require('./store');

const ROOT = path.join(__dirname, '..');
const SESSION_DAYS = 30;
const MAX_BODY = 5 * 1024 * 1024;
const SQLITE_CONSTRAINT_UNIQUE = 2067;
const scrypt = promisify(crypto.scrypt);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png'
};

/* ---------- passwords & sessions ---------- */
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
async function verifyPassword(password, stored) {
  const [, salt, hash] = stored.split('$');
  const key = await scrypt(password, Buffer.from(salt, 'base64'), 64);
  return crypto.timingSafeEqual(key, Buffer.from(hash, 'base64'));
}
const DUMMY_HASH = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/* brute-force protection: at most 10 failed logins per IP+email in 15 minutes */
const failures = new Map();
const FAIL_WINDOW = 15 * 60000;
function tooManyFailures(key) {
  const f = failures.get(key);
  if (f && Date.now() - f.first > FAIL_WINDOW) { failures.delete(key); return false; }
  return !!f && f.count >= 10;
}
function recordFailure(key) {
  if (failures.size > 1000) failures.forEach((v, k) => { if (Date.now() - v.first > FAIL_WINDOW) failures.delete(k); });
  const f = failures.get(key) || { count: 0, first: Date.now() };
  f.count++;
  failures.set(key, f);
}

function createApp({ dbFile }) {
  const store = open(dbFile);
  const { db } = store;
  const q = {
    userByEmail: db.prepare('SELECT id, email, password_hash FROM users WHERE email = ?'),
    insertUser: db.prepare('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)'),
    insertSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
    session: db.prepare(`SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id
                         WHERE s.token_hash = ? AND s.expires_at > ?`),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?')
  };

  /* ---------- helpers ---------- */
  function send(res, status, body, headers = {}) {
    res.writeHead(status, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, headers));
    res.end(JSON.stringify(body));
  }
  function readJSON(req) {
    return new Promise((resolve, reject) => {
      if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return reject(new BadRequest('Content-Type must be application/json'));
      let size = 0;
      const chunks = [];
      // an oversized body is read to the end and discarded, so the 400 still reaches the client
      req.on('data', (c) => {
        size += c.length;
        if (size <= MAX_BODY) chunks.push(c);
      });
      req.on('end', () => {
        if (size > MAX_BODY) return reject(new BadRequest('Request is too large'));
        let body;
        try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (e) { return reject(new BadRequest('Invalid JSON')); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) return reject(new BadRequest('Expected a JSON object'));
        resolve(body);
      });
      req.on('error', reject);
    });
  }
  function bearerToken(req) {
    const m = (req.headers.authorization || '').match(/^Bearer ([A-Za-z0-9_-]{20,})$/);
    return m ? m[1] : null;
  }
  function currentUser(req) {
    const token = bearerToken(req);
    return token ? q.session.get(sha256(token), Date.now()) || null : null;
  }
  function startSession(res, user, status) {
    const token = crypto.randomBytes(32).toString('base64url');
    q.insertSession.run(sha256(token), user.id, Date.now() + SESSION_DAYS * 86400000);
    send(res, status, { user: { id: user.id, email: user.email }, token });
  }
  /** The API is for this site only: browsers always send Origin on cross-origin requests. */
  function sameOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return true;
    try { return new URL(origin).host === req.headers.host; } catch (e) { return false; }
  }

  /* ---------- API ---------- */
  async function credentials(req) {
    const body = await readJSON(req);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new BadRequest('Enter a valid email address');
    if (password.length < 8 || password.length > 128) throw new BadRequest('Password must be 8–128 characters');
    return { email, password };
  }

  async function api(req, res, route) {
    const reply = (status, body) => send(res, status, body);
    const user = currentUser(req);

    switch (`${req.method} ${route}`) {
      case 'GET auth/me':
        return reply(200, { user });

      case 'POST auth/register': {
        const { email, password } = await credentials(req);
        if (q.userByEmail.get(email)) return reply(409, { error: 'An account with this email already exists' });
        const account = { id: `usr_${crypto.randomUUID()}`, email };
        try {
          q.insertUser.run(account.id, email, await hashPassword(password), new Date().toISOString());
        } catch (e) {
          // two registrations for the same email at the same moment
          if (e.errcode === SQLITE_CONSTRAINT_UNIQUE) return reply(409, { error: 'An account with this email already exists' });
          throw e;
        }
        return startSession(res, account, 201);
      }

      case 'POST auth/login': {
        const { email, password } = await credentials(req);
        const key = `${req.socket.remoteAddress}|${email}`;
        if (tooManyFailures(key)) return reply(429, { error: 'Too many attempts. Try again in 15 minutes' });
        const account = q.userByEmail.get(email);
        const ok = await verifyPassword(password, account ? account.password_hash : DUMMY_HASH);
        if (!account || !ok) { recordFailure(key); return reply(401, { error: 'Wrong email or password' }); }
        failures.delete(key);
        return startSession(res, account, 200);
      }

      case 'POST auth/logout': {
        const token = bearerToken(req);
        if (token) q.deleteSession.run(sha256(token));
        return reply(200, { ok: true });
      }

      case 'GET data':
        if (!user) return reply(401, { error: 'Please sign in' });
        return reply(200, store.loadAll(user.id));

      case 'POST sync':
        if (!user) return reply(401, { error: 'Please sign in' });
        store.applyOps(user.id, (await readJSON(req)).ops);
        return reply(200, { ok: true });

      default:
        return reply(404, { error: 'Not found' });
    }
  }

  /* ---------- static files: only the front-end, never data/, server/ or dotfiles ---------- */
  function serveStatic(req, res, pathname) {
    let rel;
    try { rel = path.posix.normalize(decodeURIComponent(pathname)); } catch (e) { rel = ''; }
    if (rel === '/') rel = '/index.html';
    const allowed = ['/index.html', '/manifest.webmanifest', '/sw.js'].includes(rel) || rel.startsWith('/assets/');
    const file = path.join(ROOT, rel);
    if (!allowed || !file.startsWith(path.join(ROOT, path.sep)) || rel.includes('/.')) return send(res, 404, { error: 'Not found' });
    fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, { error: 'Not found' });
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' });
      res.end(data);
    });
  }

  const server = http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    try {
      if (pathname.startsWith('/api/')) {
        if (!sameOrigin(req)) return send(res, 403, { error: 'Cross-origin request blocked' });
        await api(req, res, pathname.slice(5));
      } else if (req.method === 'GET' || req.method === 'HEAD') serveStatic(req, res, pathname);
      else send(res, 405, { error: 'Method not allowed' });
    } catch (e) {
      if (e instanceof BadRequest) send(res, 400, { error: e.message });
      else { console.error(e); send(res, 500, { error: 'Server error' }); }
    }
  });
  server.on('close', () => db.close());
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 8080;
  const dbFile = process.env.UNITASK_DB || path.join(ROOT, 'data', 'unitask.db');
  createApp({ dbFile }).listen(port, '0.0.0.0', () => {
    console.log(`UniTask server is running (database: ${path.relative(ROOT, dbFile)})`);
    console.log(`  This computer: http://localhost:${port}`);
    // inside Docker the container's own IP is useless: the port is published on the host instead
    if (process.env.UNITASK_IN_DOCKER) return console.log('  Other devices on the same Wi-Fi: http://<this computer\'s IP>:8080');
    let interfaces;
    try { interfaces = os.networkInterfaces(); }
    catch { return; } // LAN discovery may be blocked even when localhost works.
    Object.values(interfaces).flat()
      .filter((i) => i && i.family === 'IPv4' && !i.internal)
      .forEach((i) => console.log(`  Same Wi-Fi:    http://${i.address}:${port}`));
  });
}

module.exports = { createApp, hashPassword };
