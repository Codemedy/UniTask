/* UniTask — sync.js
 * Talks to the UniTask server (server/index.js) when the app is served by it.
 *
 *   DB write ──▶ queue (saved in LocalStorage) ──POST /api/sync──▶ SQLite
 *   GET /api/data ──▶ DB.hydrate() on start, on focus and every 30 s
 *
 * The UI keeps working on the local copy, so it stays instant and survives a
 * lost connection: queued changes are sent again when the network is back.
 * Opened from GitHub Pages or as a file there is no server: accounts then live
 * in the browser (local-auth.js).
 */
(function (UT) {
  'use strict';

  const { DB } = UT;
  const RETRY_MS = 10000;
  const PULL_MS = 30000;
  const ACCOUNT_KEY = 'unitask.account'; // last signed-in account, for starting while the server is unreachable
  const TOKEN_KEY = 'unitask.token';     // session token, sent as "Authorization: Bearer …"
  let user = null;
  let queue = [];
  let sending = false;
  let pulling = null;   // the pull in progress, so focus + interval never overlap
  let lastPulled = null; // server response of the last pull: unchanged data is not re-rendered
  let timer = null;
  let isolate = 0;      // after a rejected batch: how many ops to resend one at a time
  let writes = 0;       // local write counter: a pull that started before a write must not undo it
  let status = 'synced';  // synced | pending | offline | error
  const statusListeners = new Set();

  function token() {
    try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
  }
  async function api(route, body) {
    const headers = body === undefined ? {} : { 'Content-Type': 'application/json' };
    if (token()) headers.Authorization = `Bearer ${token()}`;
    const res = await fetch(`api/${route}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Server error (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function setStatus(s) {
    status = s;
    statusListeners.forEach((fn) => fn(s));
  }
  function save() {
    try { localStorage.setItem(DB.key('queue'), JSON.stringify(queue)); } catch (e) { /* memory-only mode */ }
  }

  function enqueue(op) {
    writes++;
    // a full replace makes every earlier queued change irrelevant
    if (op.op === 'replace') queue = [];
    queue.push(op);
    save();
    setStatus('pending');
    clearTimeout(timer);
    timer = setTimeout(flush, 300); // batch quick successive writes into one request
  }

  /** Remove exactly the ops that were sent (the queue may have changed meanwhile). */
  function dropSent(batch) {
    const sent = new Set(batch);
    queue = queue.filter((op) => !sent.has(op));
    save();
  }

  /** The queue stays in LocalStorage and is sent after signing in again. */
  function sessionExpired() {
    clearTimeout(timer);
    setStatus('error');
    UT.UI.toast('Session expired: sign in again', 'error');
    setTimeout(() => location.reload(), 2000);
  }

  async function flush() {
    if (sending || !queue.length) return;
    sending = true;
    const batch = queue.slice(0, isolate ? 1 : queue.length);
    // "replace" carries no data in the queue: the snapshot is taken when it is sent
    const ops = batch.map((op) => (op.op === 'replace' ? { op: 'replace', data: DB.exportData() } : op));
    let next = null;
    try {
      await api('sync', { ops });
      if (isolate) isolate--;
      dropSent(batch);
      setStatus(queue.length ? 'pending' : 'synced');
      if (queue.length) next = flush;
    } catch (e) {
      if (e.status === 400 && batch.length > 1) {
        // the server applies a batch all-or-nothing: resend one by one to drop only the bad change
        isolate = batch.length;
        next = flush;
      } else if (e.status === 400) {
        if (isolate) isolate--;
        dropSent(batch);
        UT.UI.toast(`A change could not be saved: ${e.message}`, 'error');
        setStatus('error');
        lastPulled = null; // reload the server's version even if it did not change
        next = pull;
      } else if (e.status === 401) {
        sessionExpired();
      } else {
        setStatus('offline');
        clearTimeout(timer);
        timer = setTimeout(flush, RETRY_MS);
      }
    } finally {
      sending = false;
    }
    if (next) return next();
  }

  /** Load the server copy. Local changes are sent first so they are never overwritten. */
  function pull() {
    if (!pulling) pulling = doPull().finally(() => { pulling = null; });
    return pulling;
  }
  async function doPull() {
    if (queue.length) {
      await flush();
      if (queue.length) return; // still offline: keep the local copy
    }
    const writesBefore = writes;
    try {
      const data = await api('data');
      if (queue.length || writes !== writesBefore) return; // edited while loading: the next pull picks it up
      const text = JSON.stringify(data);
      if (text !== lastPulled) {
        lastPulled = text;
        // a brand-new account starts empty; the reset also saves its settings, so it counts as set up
        if (data.settings === null) { DB.reset({ withDemo: false }); UT.welcomeNewAccount(); }
        else DB.hydrate(data);
      }
      setStatus('synced');
    } catch (e) {
      if (e.status === 401) sessionExpired();
      else setStatus('offline');
    }
  }

  function rememberAccount(account) {
    try {
      if (account) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
      else { localStorage.removeItem(ACCOUNT_KEY); localStorage.removeItem(TOKEN_KEY); }
    } catch (e) { /* storage blocked */ }
  }
  /** login / register: keep the session token, then the page reloads into the account. */
  async function authenticate(route, email, password) {
    const data = await api(route, { email, password });
    localStorage.setItem(TOKEN_KEY, data.token);
    return data;
  }

  UT.Sync = {
    get user() { return user; },
    onStatus(fn) { statusListeners.add(fn); fn(status); },

    /** null when the app is not served by the UniTask server (GitHub Pages, file://, python http.server). */
    async detect() {
      try {
        const data = await api('auth/me');
        rememberAccount(data.user);
        return { user: data.user || null };
      } catch (e) {
        if (e.status === 404 || location.protocol === 'file:') return null;
        // server down or restarting: a signed-in user keeps working on the local copy
        let account = null;
        try { account = JSON.parse(localStorage.getItem(ACCOUNT_KEY)); } catch (err) { /* none */ }
        return account ? { user: account } : null;
      }
    },

    login: (email, password) => authenticate('auth/login', email, password),
    register: (email, password) => authenticate('auth/register', email, password),

    /** Start syncing the signed-in account. Call after DB.init with the user's prefix. */
    start(account) {
      user = account;
      try { queue = JSON.parse(localStorage.getItem(DB.key('queue')) || '[]'); } catch (e) { queue = []; }
      DB.setMirror(enqueue);
      pull();
      window.addEventListener('online', flush);
      window.addEventListener('focus', pull);
      setInterval(() => { if (document.visibilityState === 'visible') pull(); }, PULL_MS);
    },

    /** Sign out and remove this account's local copy from the browser. */
    async logout() {
      await flush();
      if (queue.length && !window.confirm('Some changes are not saved to the server yet and will be lost. Sign out anyway?')) return;
      await api('auth/logout', {}).catch(() => {});
      DB.clearLocal();
      rememberAccount(null);
      location.reload();
    }
  };
})(globalThis.UT = globalThis.UT || {});
