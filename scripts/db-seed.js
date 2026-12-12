/* UniTask — scripts/db-seed.js
 * Creates (or refreshes) the server's SQLite database with a demo account that
 * holds the same demo semester the browser version shows on first launch.
 *
 *   npm run db:seed                       → data/unitask.db (used by npm start)
 *   npm run db:demo                       → database/unitask-demo.db (fresh copy to open in DB Browser)
 *   node scripts/db-seed.js --db <file> [--email <e>] [--password <p>] [--fresh]
 *
 * Re-running is safe: the demo user's rows are replaced, other accounts stay untouched.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { open } = require('../server/store');
const { hashPassword } = require('../server/index');
const { loadApp } = require('../tests/load-app');

const ROOT = path.join(__dirname, '..');

function parseArgs(argv) {
  const args = { db: path.join(ROOT, 'data', 'unitask.db'), email: 'demo@unitask.app', password: 'demo1234', fresh: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--fresh') args.fresh = true;
    else if (['--db', '--email', '--password'].includes(a) && argv[i + 1]) args[a.slice(2)] = argv[++i];
    else throw new Error(`Unknown argument: ${a}`);
  }
  args.db = path.resolve(args.db);
  return args;
}

/** Build the demo semester with the real browser data layer (UT.DB + UT.seedDemo). */
function demoData() {
  const { UT } = loadApp();
  UT.DB.init({ seed: true });
  return JSON.parse(JSON.stringify(UT.DB.exportData()));
}

async function seed({ db: file, email, password, fresh }) {
  if (fresh && file !== ':memory:') ['', '-wal', '-shm'].forEach((s) => fs.rmSync(file + s, { force: true }));
  const store = open(file);
  const { db } = store;
  try {
    let user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (!user) {
      user = { id: `usr_${crypto.randomUUID()}` };
      db.prepare('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)')
        .run(user.id, email, await hashPassword(password), new Date().toISOString());
    } else {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(password), user.id);
    }
    const data = demoData();
    store.applyOps(user.id, [{ op: 'replace', data: { tables: data.tables, settings: Object.assign({}, data.settings, { userName: 'Demo Student' }) } }]);

    const counts = {};
    ['courses', 'tasks', 'subtasks', 'classes', 'notes', 'grades', 'study_blocks', 'focus_sessions', 'activity'].forEach((t) => {
      counts[t] = db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`).get(user.id).n;
    });
    // one file, no -wal/-shm companions, so the .db can be copied or opened anywhere
    db.exec('PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode = DELETE;');
    return { userId: user.id, counts };
  } finally {
    db.close();
  }
}

if (require.main === module) {
  const args = parseArgs(process.argv.slice(2));
  seed(args).then(({ counts }) => {
    console.log(`Database ready: ${path.relative(ROOT, args.db) || args.db}`);
    console.log(`  Demo account: ${args.email} / ${args.password}`);
    Object.entries(counts).forEach(([t, n]) => console.log(`  ${t.padEnd(15)} ${n}`));
  }).catch((e) => { console.error(e.message); process.exit(1); });
}

module.exports = { seed, demoData };
