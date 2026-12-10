/* UniTask — local-auth.js
 * Accounts without a server (GitHub Pages, opening index.html as a file).
 * Accounts live in this browser's LocalStorage: the password is stored only as
 * a salted PBKDF2-SHA-256 hash, and each account keeps its data under its own
 * key prefix, exactly like a signed-in server account. This separates people
 * who share a browser; it is not protection against someone who can read the
 * browser's storage, and an account cannot be opened on another device.
 */
(function (UT) {
  'use strict';

  const ACCOUNTS_KEY = 'unitask.local.accounts';
  const SESSION_KEY = 'unitask.local.session';
  const ITERATIONS = 150000;

  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  function accounts() {
    try { return JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '[]'); } catch (e) { return []; }
  }
  async function hash(password, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256));
  }
  function fail(message) {
    const err = new Error(message);
    err.status = 400; // shown to the user as is, like a server error message
    throw err;
  }
  function check(email, password) {
    email = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) fail('Enter a valid email address');
    if (password.length < 8 || password.length > 128) fail('Password must be 8–128 characters');
    return email;
  }
  const publicPart = (a) => ({ id: a.id, email: a.email });

  UT.LocalAuth = {
    local: true,
    /** Web Crypto needs a secure context (https or localhost). */
    supported: !!(globalThis.crypto && crypto.subtle),

    /** The account signed in on this browser, or null. */
    current() {
      let id = null;
      try { id = localStorage.getItem(SESSION_KEY); } catch (e) { return null; }
      const a = accounts().find((x) => x.id === id);
      return a ? publicPart(a) : null;
    },

    async register(email, password) {
      email = check(email, password);
      const list = accounts();
      if (list.some((a) => a.email === email)) fail('An account with this email already exists in this browser');
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const account = { id: `loc_${crypto.randomUUID()}`, email, salt: b64(salt), hash: await hash(password, salt) };
      list.push(account);
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
      localStorage.setItem(SESSION_KEY, account.id);
      return { user: publicPart(account) };
    },

    async login(email, password) {
      email = check(email, password);
      const account = accounts().find((a) => a.email === email);
      if (!account || await hash(password, unb64(account.salt)) !== account.hash) fail('Wrong email or password');
      localStorage.setItem(SESSION_KEY, account.id);
      return { user: publicPart(account) };
    },

    /** Data stays in the browser: signing out only ends the session. */
    logout() {
      localStorage.removeItem(SESSION_KEY);
      location.reload();
    }
  };
})(globalThis.UT = globalThis.UT || {});
