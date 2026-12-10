/* Unit tests for browser-only accounts (assets/js/local-auth.js). Run with:  npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./load-app');

test('register, sign out, sign in: password is stored only as a salted hash', async () => {
  const { UT, store } = loadApp(['local-auth.js']);
  const auth = UT.LocalAuth;
  assert.equal(auth.supported, true);
  const { user } = await auth.register('Arsen@Example.com', 'secret-pass');
  assert.equal(user.email, 'arsen@example.com');
  assert.equal(auth.current().id, user.id);
  const saved = store.get('unitask.local.accounts');
  assert.ok(!saved.includes('secret-pass'));

  store.delete('unitask.local.session'); // sign out without reloading
  assert.equal(auth.current(), null);
  await assert.rejects(auth.login('arsen@example.com', 'wrong-pass'), /Wrong email or password/);
  await assert.rejects(auth.register('arsen@example.com', 'another-pass'), /already exists/);
  await assert.rejects(auth.register('not-an-email', 'secret-pass'), /valid email/);
  assert.equal((await auth.login('ARSEN@example.com', 'secret-pass')).user.id, user.id);
});

test('two local accounts keep separate data', async () => {
  const { UT, store } = loadApp(['local-auth.js']);
  const a = (await UT.LocalAuth.register('a@example.com', 'secret-pass')).user;
  const b = (await UT.LocalAuth.register('b@example.com', 'secret-pass')).user;
  UT.DB.init({ prefix: `unitask.u.${a.id}.`, seed: false });
  UT.DB.insert('courses', { name: 'Only A', color: '#123456' });
  UT.DB.init({ prefix: `unitask.u.${b.id}.`, seed: false });
  assert.equal(UT.DB.count('courses'), 0);
  const [sa, sb] = JSON.parse(store.get('unitask.local.accounts')).map((x) => x.salt);
  assert.notEqual(sa, sb, 'every account gets its own salt');
});
