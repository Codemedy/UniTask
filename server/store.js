/* UniTask server — store.js
 * SQLite data access. Column lists and types come from the same SCHEMA the
 * browser uses (assets/js/schema.js), so client and server cannot drift apart.
 * Rows travel as camelCase JSON and are stored in snake_case columns.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

require('../assets/js/schema.js');
const S = globalThis.UT.SCHEMA;

const TABLES = Object.keys(S.tables); // parent tables first
const SQLITE_CONSTRAINT = 19;
const SQLITE_MISMATCH = 20;
const ACTIVITY_LIMIT = S.tables.activity.maxRows;
const snake = (name) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

class BadRequest extends Error {}

function open(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  const ddl = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  // Older databases have a narrower CHECK on activity.entity and no focus snapshots.
  db.exec('BEGIN IMMEDIATE');
  try {
    const oldLog = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='activity'").get();
    const rebuild = oldLog && !oldLog.sql.includes("'studyBlocks'");
    if (rebuild) db.exec('ALTER TABLE activity RENAME TO activity_v1; DROP INDEX IF EXISTS idx_activity_time;');
    db.exec(ddl);
    if (rebuild) db.exec('INSERT INTO activity SELECT * FROM activity_v1; DROP TABLE activity_v1;');
    const cols = db.prepare('PRAGMA table_info(focus_sessions)').all().map(c => c.name);
    if (!cols.includes('title')) db.exec('ALTER TABLE focus_sessions ADD COLUMN title TEXT CHECK (length(title) <= 120)');
    if (!cols.includes('ended_at')) db.exec('ALTER TABLE focus_sessions ADD COLUMN ended_at TEXT');
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    db.close();
    throw err;
  }
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());

  /* prepared statements per table, built from SCHEMA */
  const stmt = {};
  TABLES.forEach((table) => {
    const defs = S.tables[table].fields;
    const fields = Object.keys(defs);
    const cols = fields.map(snake);
    const update = cols.filter((c) => c !== 'id' && c !== 'created_at').map((c) => `${c} = excluded.${c}`);
    stmt[table] = {
      fields,
      defs,
      cols,
      upsert: db.prepare(`INSERT INTO ${snake(table)} (user_id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})
                          ON CONFLICT (user_id, id) DO UPDATE SET ${update.join(', ')}`),
      remove: db.prepare(`DELETE FROM ${snake(table)} WHERE user_id = ? AND id = ?`),
      clear: db.prepare(`DELETE FROM ${snake(table)} WHERE user_id = ?`),
      select: db.prepare(table === 'activity'
        ? `SELECT ${cols.join(', ')} FROM activity WHERE user_id = ? ORDER BY created_at DESC LIMIT ${ACTIVITY_LIMIT}`
        : `SELECT ${cols.join(', ')} FROM ${snake(table)} WHERE user_id = ? ORDER BY rowid`)
    };
  });
  const trimActivity = db.prepare(`DELETE FROM activity WHERE user_id = ? AND id NOT IN
    (SELECT id FROM activity WHERE user_id = ? ORDER BY created_at DESC LIMIT ${ACTIVITY_LIMIT})`);
  const getSettings = db.prepare('SELECT data FROM settings WHERE user_id = ?');
  const putSettings = db.prepare('INSERT INTO settings (user_id, data) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data');

  /* JS value → SQLite value, by SCHEMA type */
  function toColumn(f, v) {
    if (v === undefined || v === null || v === '') return f.type === 'tags' ? '[]' : f.type === 'bool' ? 0 : null;
    if (f.type === 'bool') return v ? 1 : 0;
    if (f.type === 'tags') {
      if (!Array.isArray(v)) throw new BadRequest('tags must be an array');
      return JSON.stringify(v.map(String));
    }
    if (typeof v === 'object') throw new BadRequest('nested values are not allowed');
    return v;
  }
  function fromColumn(f, v) {
    if (f.type === 'bool') return v === 1;
    if (f.type === 'tags') return JSON.parse(v);
    if (v === null && f.type === 'string') return '';
    return v;
  }

  function upsertRow(userId, table, row) {
    if (!row || typeof row !== 'object' || typeof row.id !== 'string') throw new BadRequest(`${table}: row id is required`);
    const { fields, defs, upsert } = stmt[table];
    upsert.run(userId, ...fields.map((name) => toColumn(defs[name], row[name])));
  }

  function cleanSettings(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new BadRequest('settings must be an object');
    const out = {};
    Object.entries(S.settings.defaults).forEach(([key, def]) => {
      if (data[key] !== undefined && typeof data[key] === typeof def) out[key] = data[key];
    });
    return JSON.stringify(out);
  }

  function replaceAll(userId, data) {
    if (!data || typeof data.tables !== 'object') throw new BadRequest('replace: tables are required');
    [...TABLES].reverse().forEach((t) => stmt[t].clear.run(userId));
    TABLES.forEach((t) => {
      const rows = data.tables[t] || [];
      if (!Array.isArray(rows)) throw new BadRequest(`replace: ${t} must be an array`);
      rows.forEach((row) => upsertRow(userId, t, row));
    });
    putSettings.run(userId, cleanSettings(data.settings || {}));
  }

  return {
    db,

    /** Everything the client needs, or settings: null for a brand-new account. */
    loadAll(userId) {
      const tables = {};
      TABLES.forEach((t) => {
        const { fields, defs, cols } = stmt[t];
        tables[t] = stmt[t].select.all(userId).map((r) => {
          const row = {};
          fields.forEach((name, i) => { row[name] = fromColumn(defs[name], r[cols[i]]); });
          return row;
        });
      });
      const s = getSettings.get(userId);
      return { tables, settings: s ? JSON.parse(s.data) : null };
    },

    /** Apply a batch of client operations atomically: all or nothing. */
    applyOps(userId, ops) {
      if (!Array.isArray(ops)) throw new BadRequest('ops must be an array');
      db.exec('BEGIN');
      try {
        ops.forEach((o) => {
          if (o && o.op === 'replace') return replaceAll(userId, o.data);
          if (o && o.op === 'settings') return putSettings.run(userId, cleanSettings(o.data));
          if (!o || !TABLES.includes(o.table)) throw new BadRequest('unknown table');
          if (o.op === 'upsert') return upsertRow(userId, o.table, o.row);
          if (o.op === 'delete') return stmt[o.table].remove.run(userId, String(o.id));
          throw new BadRequest('unknown operation');
        });
        trimActivity.run(userId, userId);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        // constraint violations (CHECK, FOREIGN KEY, NOT NULL, STRICT types) are the client's fault
        const code = e.errcode & 0xff; // primary SQLite result code
        if (e instanceof BadRequest || code === SQLITE_CONSTRAINT || code === SQLITE_MISMATCH) throw new BadRequest(e.message);
        throw e;
      }
    }
  };
}

module.exports = { open, BadRequest };
