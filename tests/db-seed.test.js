/* The SQLite demo database: scripts/db-seed.js fills every table and keeps the FK rules. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { seed } = require('../scripts/db-seed');

test('db-seed creates a demo account with data in every table, and re-running replaces it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitask-seed-'));
  const file = path.join(dir, 'demo.db');
  try {
    const first = await seed({ db: file, email: 'demo@unitask.app', password: 'demo1234', fresh: true });
    for (const [table, n] of Object.entries(first.counts)) assert.ok(n > 0, `${table} should not be empty`);
    const again = await seed({ db: file, email: 'demo@unitask.app', password: 'demo1234', fresh: false });
    assert.equal(again.userId, first.userId);
    assert.deepEqual(again.counts, first.counts);

    const db = new DatabaseSync(file);
    db.exec('PRAGMA foreign_keys = ON');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
    // deleting a course: classes and grades cascade, tasks are unlinked (trigger = ON DELETE SET NULL)
    const course = db.prepare('SELECT id FROM courses LIMIT 1').get().id;
    db.prepare('DELETE FROM courses WHERE id = ?').run(course);
    for (const t of ['classes', 'grades', 'tasks', 'notes', 'focus_sessions']) {
      assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE course_id = ?`).get(course).n, 0, t);
    }
    db.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
