/* UniTask — notify.js
 * Deadline reminders: 1 day before, 1 hour before and when a task becomes overdue.
 *   - in the app: a toast and the bell in the top bar (list of recent reminders)
 *   - in the system: a browser / phone notification, if the user allowed it
 * Checked every minute while the app is open and after every data change.
 * Each reminder fires once (remembered per account in LocalStorage).
 */
(function (UT) {
  'use strict';

  const { U, DB, UI } = UT;
  const HOUR = 3600000;
  const MAX_ITEMS = 30;
  const KIND_TEXT = { day: 'Due in less than 24 hours', hour: 'Due in less than an hour', overdue: 'Overdue' };
  let state = { fired: [], items: [] };

  /** Deadline as a Date: dueDate + dueTime (end of day when no time is set). */
  function deadlineOf(task) {
    const d = U.parseDate(task.dueDate);
    d.setMinutes(U.timeToMin(task.dueTime || '23:59'));
    return d;
  }

  /**
   * Pure function (unit-tested): which reminders are due now.
   * For every open task only the most urgent stage is considered, so a task
   * first seen 30 minutes before its deadline gets one "hour" reminder, not two.
   */
  function dueReminders(tasks, now, fired) {
    const seen = new Set(fired);
    const out = [];
    tasks.forEach((t) => {
      if (t.status === 'done' || !t.dueDate) return;
      const left = deadlineOf(t).getTime() - now;
      const kind = left <= 0 ? 'overdue' : left <= HOUR ? 'hour' : left <= 24 * HOUR ? 'day' : null;
      if (!kind) return;
      const key = `${t.id}|${kind}|${t.dueDate} ${t.dueTime || ''}`;
      if (!seen.has(key)) out.push({ key, kind, task: t });
    });
    return out;
  }

  function load() {
    try { state = Object.assign({ fired: [], items: [] }, JSON.parse(localStorage.getItem(DB.key('notify')) || '{}')); } catch (e) { /* defaults */ }
  }
  function save() {
    state.fired = state.fired.slice(-500);
    try { localStorage.setItem(DB.key('notify'), JSON.stringify(state)); } catch (e) { /* memory only */ }
  }

  /* ---------- system notifications ---------- */
  const systemSupported = () => 'Notification' in window && window.isSecureContext;
  async function showSystem(title, body, tag, route = 'tasks') {
    if (!systemSupported() || Notification.permission !== 'granted' || !DB.settings().systemNotifications) return;
    const options = { body, tag, icon: 'assets/icon.svg', data: { url: `${location.href.split('#')[0]}#/${route}` } };
    try {
      // phones only allow notifications shown through the service worker
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
      if (reg) await reg.showNotification(title, options);
      else new Notification(title, options);
    } catch (e) { console.warn('[UniTask] notification failed', e); }
  }

  /* ---------- check & deliver ---------- */
  function check() {
    if (!DB.settings().notifications) return;
    const due = dueReminders(DB.all('tasks'), Date.now(), state.fired);
    if (!due.length) return;
    due.forEach((r) => {
      state.fired.push(r.key);
      state.items.unshift({ id: r.key, kind: r.kind, title: r.task.title, at: new Date().toISOString(), read: false });
    });
    state.items = state.items.slice(0, MAX_ITEMS);
    save();
    renderBell();

    // only the fixed text is translated here: task titles must stay as the student wrote them
    const t = UT.I18n.t;
    if (due.length === 1) {
      const { kind, task, key } = due[0];
      const title = `${t(KIND_TEXT[kind])}: ${task.title}`;
      UI.toast(title, kind === 'overdue' ? 'error' : 'info');
      showSystem(title, `${t('Deadline')} ${t(U.formatDate(task.dueDate))}${task.dueTime ? `, ${task.dueTime}` : ''}`, key);
    } else {
      const text = t(`${U.plural(due.length, 'deadline')} need attention`);
      UI.toast(text, 'error');
      showSystem(`UniTask: ${text}`, due.map((r) => `• ${r.task.title} (${t(KIND_TEXT[r.kind])})`).join('\n'), 'unitask-summary');
    }
  }

  /* ---------- bell + panel in the top bar ---------- */
  function renderBell() {
    const unread = state.items.filter((i) => !i.read).length;
    const badge = UI.$('#bell-badge');
    badge.hidden = !unread;
    badge.textContent = unread > 9 ? '9+' : unread;
    UI.$('#bell-btn').setAttribute('aria-label', unread ? `Reminders: ${unread} unread` : 'Reminders');
    const panel = UI.$('#bell-panel');
    if (panel.hidden) return;
    panel.innerHTML = `
      <div class="bell-head"><b>Reminders</b>${state.items.length ? '<button class="bell-clear small" type="button" data-clear>Clear</button>' : ''}</div>
      ${state.items.length ? `<ul class="bell-list">${state.items.map((i) => `
        <li class="${i.read ? '' : 'unread'}"><a href="#/tasks">
          <span class="bell-kind bell-${i.kind}">${UI.icon(i.kind === 'overdue' ? 'alert' : 'clock')}${KIND_TEXT[i.kind]}</span>
          <span class="bell-title">${U.esc(i.title)}</span>
          <span class="muted tiny">${U.esc(U.timeAgo(i.at))}</span></a></li>`).join('')}</ul>`
        : '<p class="muted small bell-empty">No reminders yet. You will see deadlines here 1 day and 1 hour before they are due.</p>'}`;
  }
  function togglePanel(open) {
    const panel = UI.$('#bell-panel');
    panel.hidden = !open;
    UI.$('#bell-btn').setAttribute('aria-expanded', String(open));
    if (open) {
      renderBell();
      state.items.forEach((i) => { i.read = true; });
      save();
      UI.$('#bell-badge').hidden = true;
    }
  }

  UT.Notify = {
    showSystem,
    dueReminders,
    systemSupported,

    /** Ask the browser for permission and switch system notifications on. */
    async enableSystem() {
      if (!systemSupported()) throw new Error('This browser cannot show notifications here (they need HTTPS or localhost)');
      const result = await Notification.requestPermission();
      if (result !== 'granted') throw new Error('Notifications are blocked. Allow them in the browser’s site settings');
      DB.saveSettings({ systemNotifications: true });
    },
    test() {
      UI.toast('Reminders are working', 'success');
      showSystem(UT.I18n.t('UniTask reminders are on'), UT.I18n.t('You will be notified 1 day and 1 hour before each deadline.'), 'unitask-test');
    },

    start() {
      load();
      UI.$('#bell').hidden = false;
      UI.$('#bell-btn').addEventListener('click', (e) => { e.stopPropagation(); togglePanel(UI.$('#bell-panel').hidden); });
      UI.$('#bell-panel').addEventListener('click', (e) => {
        if (e.target.closest('[data-clear]')) { state.items = []; save(); renderBell(); return; }
        if (e.target.closest('a')) togglePanel(false);
        e.stopPropagation();
      });
      document.addEventListener('click', () => { if (!UI.$('#bell-panel').hidden) togglePanel(false); });
      renderBell();
      DB.subscribe(() => check());
      setInterval(check, 60000);
      setTimeout(check, 1500); // after the welcome toast
    }
  };
})(globalThis.UT = globalThis.UT || {});
