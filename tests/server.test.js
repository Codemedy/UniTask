/* Integration tests for the UniTask server: accounts, sessions, data sync,
 * per-user isolation and the SQLite foreign-key rules. Run with:  npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server/index.js');
const { loadApp, plain } = require('./load-app');

let server;
let base;

test.before(async () => {
  server = createApp({ dbFile: ':memory:' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => server.close(resolve)));

/** Minimal client that keeps the session token, like sync.js in a browser tab. */
function client() {
  let token = '';
  return async function call(route, body, headers = {}) {
    const res = await fetch(`${base}/api/${route}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: Object.assign(body === undefined ? {} : { 'Content-Type': 'application/json' }, token ? { Authorization: `Bearer ${token}` } : {}, headers),
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const json = await res.json();
    if (json && json.token) token = json.token;
    return { status: res.status, body: json, headers: res.headers };
  };
}

const now = new Date().toISOString();
const course = (id, name = 'Databases') => ({ id, name, code: '', teacher: '', color: '#2a78d6', credits: 5, createdAt: now, updatedAt: now });
const task = (id, courseId) => ({ id, courseId, title: 'ER diagram', description: '', type: 'assignment', priority: 'high', status: 'todo',
  dueDate: '2026-12-20', dueTime: '18:00', estimatedHours: 3, completedAt: null, createdAt: now, updatedAt: now });

test('register → session token → me; wrong password and duplicate email are rejected', async () => {
  const a = client();
  const reg = await a('auth/register', { email: 'Ruslan@Example.com', password: 'secret-pass' });
  assert.equal(reg.status, 201);
  assert.match(reg.body.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal((await client()('data', undefined, { Authorization: 'Bearer forged-token-forged-token-1234' })).status, 401);
  assert.equal((await a('auth/me')).body.user.email, 'ruslan@example.com');

  const dup = await client()('auth/register', { email: 'ruslan@example.com', password: 'another-pass' });
  assert.equal(dup.status, 409);
  const bad = await client()('auth/login', { email: 'ruslan@example.com', password: 'wrong-pass' });
  assert.equal(bad.status, 401);
  const short = await client()('auth/register', { email: 'x@example.com', password: '123' });
  assert.equal(short.status, 400);

  const b = client();
  assert.equal((await b('auth/login', { email: 'ruslan@example.com', password: 'secret-pass' })).status, 200);
  assert.equal((await b('auth/logout', {})).status, 200);
  assert.equal((await b('auth/me')).body.user, null);
  assert.equal((await b('data')).status, 401);
});

test('a new account has no settings; synced rows come back with the right types', async () => {
  const a = client();
  await a('auth/register', { email: 'arsen@example.com', password: 'secret-pass' });
  assert.equal((await a('data')).body.settings, null);

  const r = await a('sync', { ops: [
    { op: 'upsert', table: 'courses', row: course('crs_1') },
    { op: 'upsert', table: 'notes', row: { id: 'nte_1', courseId: 'crs_1', taskId: null, title: 'Joins', content: 'LEFT JOIN', tags: ['sql', 'exam'], pinned: true, createdAt: now, updatedAt: now } },
    { op: 'settings', data: { userName: 'Arsen', theme: 'dark', evil: '<script>' } }
  ] });
  assert.equal(r.status, 200);
  const data = (await a('data')).body;
  assert.equal(data.tables.courses[0].name, 'Databases');
  assert.deepEqual(data.tables.notes[0].tags, ['sql', 'exam']);
  assert.equal(data.tables.notes[0].pinned, true);
  assert.deepEqual(data.settings, { userName: 'Arsen', theme: 'dark' });
});

test('users cannot see or reference each other’s rows', async () => {
  const a = client();
  const b = client();
  await a('auth/register', { email: 'amirkhan@example.com', password: 'secret-pass' });
  await b('auth/register', { email: 'other@example.com', password: 'secret-pass' });
  await a('sync', { ops: [{ op: 'upsert', table: 'courses', row: course('crs_shared', 'A’s course') }] });

  assert.equal((await b('data')).body.tables.courses.length, 0);
  // same id in another account is a different row
  assert.equal((await b('sync', { ops: [{ op: 'upsert', table: 'courses', row: course('crs_shared', 'B’s course') }] })).status, 200);
  assert.equal((await a('data')).body.tables.courses[0].name, 'A’s course');
  // B deleting "crs_shared" only deletes B's row
  await b('sync', { ops: [{ op: 'delete', table: 'courses', id: 'crs_shared' }] });
  assert.equal((await a('data')).body.tables.courses.length, 1);
  // a foreign key to a course B does not own is rejected by SQLite
  const fk = await b('sync', { ops: [{ op: 'upsert', table: 'tasks', row: task('tsk_x', 'crs_shared') }] });
  assert.equal(fk.status, 400);
  assert.match(fk.body.error, /FOREIGN KEY/);
});

test('server applies ON DELETE CASCADE / SET NULL like the browser database', async () => {
  const a = client();
  await a('auth/register', { email: 'cascade@example.com', password: 'secret-pass' });
  await a('sync', { ops: [
    { op: 'upsert', table: 'courses', row: course('crs_db') },
    { op: 'upsert', table: 'classes', row: { id: 'cls_1', courseId: 'crs_db', day: 2, startTime: '09:00', endTime: '10:30', kind: 'lecture', location: '', createdAt: now, updatedAt: now } },
    { op: 'upsert', table: 'tasks', row: task('tsk_1', 'crs_db') },
    { op: 'upsert', table: 'subtasks', row: { id: 'sub_1', taskId: 'tsk_1', title: 'Entities', done: false, position: 0, createdAt: now, updatedAt: now } }
  ] });
  await a('sync', { ops: [{ op: 'delete', table: 'courses', id: 'crs_db' }] });
  let t = (await a('data')).body.tables;
  assert.equal(t.classes.length, 0, 'classes CASCADE');
  assert.equal(t.tasks[0].courseId, null, 'tasks SET NULL');
  assert.equal(t.subtasks.length, 1);

  await a('sync', { ops: [{ op: 'delete', table: 'tasks', id: 'tsk_1' }] });
  t = (await a('data')).body.tables;
  assert.equal(t.subtasks.length, 0, 'subtasks CASCADE');
});

test('a batch is all-or-nothing and invalid data is rejected', async () => {
  const a = client();
  await a('auth/register', { email: 'atomic@example.com', password: 'secret-pass' });
  const r = await a('sync', { ops: [
    { op: 'upsert', table: 'courses', row: course('crs_ok') },
    { op: 'upsert', table: 'tasks', row: Object.assign(task('tsk_bad', 'crs_ok'), { priority: 'urgent' }) }
  ] });
  assert.equal(r.status, 400);
  assert.equal((await a('data')).body.tables.courses.length, 0);
  assert.equal((await a('sync', { ops: [{ op: 'upsert', table: 'users', row: { id: 'x' } }] })).status, 400);
});

test('replace swaps all data at once (import / reset demo)', async () => {
  const a = client();
  await a('auth/register', { email: 'replace@example.com', password: 'secret-pass' });
  await a('sync', { ops: [{ op: 'upsert', table: 'courses', row: course('crs_old') }] });
  await a('sync', { ops: [{ op: 'replace', data: { settings: { userName: 'New' }, tables: { courses: [course('crs_new', 'Calculus')], tasks: [task('tsk_n', 'crs_new')] } } }] });
  const data = (await a('data')).body;
  assert.deepEqual(data.tables.courses.map((c) => c.id), ['crs_new']);
  assert.equal(data.tables.tasks[0].courseId, 'crs_new');
  assert.equal(data.settings.userName, 'New');
});

test('the demo semester a new account starts with passes every SQLite constraint unchanged', async () => {
  const { UT } = loadApp();
  UT.DB.init();
  const exported = plain(UT.DB.exportData());
  const a = client();
  await a('auth/register', { email: 'demo@example.com', password: 'secret-pass' });
  assert.equal((await a('sync', { ops: [{ op: 'replace', data: exported }] })).status, 200);
  const back = (await a('data')).body;
  ['courses', 'tasks', 'subtasks', 'classes', 'notes'].forEach((t) => assert.deepEqual(back.tables[t], exported.tables[t], t));
  assert.equal(back.tables.activity.length, exported.tables.activity.length);
});

test('requests from other sites are blocked and only front-end files are served', async () => {
  const evil = await client()('auth/login', { email: 'ruslan@example.com', password: 'secret-pass' }, { Origin: 'https://evil.example' });
  assert.equal(evil.status, 403);
  assert.equal((await fetch(`${base}/`)).status, 200);
  assert.equal((await fetch(`${base}/assets/js/db.js`)).status, 200);
  for (const p of ['/server/index.js', '/data/unitask.db', '/package.json', '/assets/../server/store.js', '/assets/%2e%2e/server/store.js', '/.git/config']) {
    assert.equal((await fetch(`${base}${p}`)).status, 404, p);
  }
});

test('bad bodies get a clear 4xx: oversized, null, and two registrations for one email at once', async () => {
  const big = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pad: 'x'.repeat(6 * 1024 * 1024) }) });
  assert.equal(big.status, 400);
  assert.match((await big.json()).error, /too large/);
  assert.equal((await client()('auth/login', null)).status, 400);
  const [r1, r2] = await Promise.all([
    client()('auth/register', { email: 'race@example.com', password: 'secret-pass' }),
    client()('auth/register', { email: 'race@example.com', password: 'secret-pass' })
  ]);
  assert.deepEqual([r1.status, r2.status].sort(), [201, 409]);
});

test('study blocks and focus snapshots sync and survive removal of their task', async () => {
  const a = client();
  await a('auth/register', { email: 'plan@example.com', password: 'example-pass' });
  const base = {createdAt:now,updatedAt:now,title:'Review',taskId:'tsk_link'};
  const block = {...base,id:'blk_a',date:'2026-12-14',startTime:'12:00',endTime:'13:00'};
  const s = await a('sync',{ops:[
    {op:'upsert',table:'tasks',row:task('tsk_link',null)},
    {op:'upsert',table:'studyBlocks',row:block},
    {op:'upsert',table:'focusSessions',row:{...base,id:'fcs_1',minutes:15,startedAt:now,endedAt:now}},
    {op:'upsert',table:'activity',row:{id:'act_a',entity:'studyBlocks',entityId:'blk_a',action:'created',label:'Review',createdAt:now}}
  ]});
  assert.equal(s.status,200);
  assert.equal((await a('data')).body.tables.studyBlocks[0].taskId,'tsk_link');
  assert.equal((await a('sync',{ops:[{op:'delete',table:'tasks',id:'tsk_link'}]})).status,200);
  const {tables} = (await a('data')).body;
  assert.equal(tables.studyBlocks[0].taskId,null);
  assert.equal(tables.focusSessions[0].taskId,null);
  assert.equal(tables.focusSessions[0].title,'Review');
  assert.equal(tables.focusSessions[0].endedAt,now);
  assert.equal(tables.activity[0].entity,'studyBlocks');
});
