/* Loads the browser scripts into Node with an in-memory localStorage (shared by the tests). */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

/* objects created inside the vm context have other prototypes: compare as plain JSON */
const plain = (x) => JSON.parse(JSON.stringify(x));

function loadApp(extraFiles = []) {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    key: (i) => [...store.keys()][i],
    get length() { return store.size; }
  };
  // Object.keys(localStorage) is used to list keys, so mirror entries as own props
  const ls = new Proxy(localStorage, {
    ownKeys: () => [...store.keys()],
    getOwnPropertyDescriptor: (t, k) => (store.has(k) ? { enumerable: true, configurable: true, value: store.get(k) } : Reflect.getOwnPropertyDescriptor(t, k))
  });
  const ctx = { console, localStorage: ls, Date, Math, JSON, crypto, btoa, atob, TextEncoder, Uint8Array, String };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ['utils.js', 'schema.js', 'db.js', 'seed.js', ...extraFiles]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', f), 'utf8'), ctx, { filename: f });
  }
  return { UT: ctx.UT, store };
}

module.exports = { loadApp, plain };
