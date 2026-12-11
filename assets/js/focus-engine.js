/* Persistent deadline-based timer. No notification/background-delivery promise. */
(function (UT) {
  'use strict';
  const { DB, U } = UT;
  let interval = null;
  const get = () => DB.settings().focusTimer;
  const put = timer => DB.saveSettings({ focusTimer: timer });
  const remaining = timer => !timer ? 0 : Math.max(0, timer.running ? timer.endsAt - Date.now() : timer.remainingMs);
  function start({ minutes, taskId = null, mode = 'focus' }) {
    if (get()) throw new Error('Finish or reset the current timer first');
    minutes = Number(minutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) throw new Error('Choose 1 to 120 minutes');
    const task = taskId ? DB.get('tasks', taskId) : null;
    if (taskId && !task) throw new Error('The selected task no longer exists');
    const duration = minutes * 60000;
    const timer = { id: U.uid('foc'), mode: mode === 'break' ? 'break' : 'focus', minutes, taskId: task ? task.id : null,
      title: task ? task.title : 'Independent study', running: true, remainingMs: duration, endsAt: Date.now() + duration };
    put(timer); return timer;
  }
  function pause() { const t = get(); if (!t || !t.running) return; const ms = remaining(t); put({ ...t, running: false, remainingMs: ms }); }
  function resume() { const t = get(); if (!t || t.running) return; put({ ...t, running: true, endsAt: Date.now() + t.remainingMs }); }
  function reset() { put(null); }
  function completeIfDue() {
    const t = get();
    if (!t || !t.running || remaining(t) > 0) return false;
    if (t.mode === 'focus' && !DB.get('focusSessions', t.id)) {
      DB.insert('focusSessions', { id: t.id, taskId: DB.get('tasks', t.taskId) ? t.taskId : null,
        title: t.title, minutes: t.minutes, endedAt: new Date(t.endsAt).toISOString() }, { keepId: true });
    }
    put(null);
    if (UT.UI && typeof document !== 'undefined') UT.UI.toast(t.mode === 'focus' ? 'Focus session saved. Time for a break!' : 'Break finished. Ready for your next task?', 'success');
    return true;
  }
  function tick() {
    try { completeIfDue(); } catch (e) { if (typeof document !== 'undefined') { const box = document.getElementById('focus-error'); if (box) box.textContent = e.message; } }
    if (typeof document === 'undefined') return;
    const t = get();
    const el = document.getElementById('focus-countdown');
    if (el && t) { const seconds = Math.ceil(remaining(t) / 1000); el.textContent = `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`; }
    const mini = document.getElementById('focus-mini');
    if (mini) { mini.hidden = !t; if(t) { const s=Math.ceil(remaining(t)/1000); mini.textContent = `${t.running?'●':'Ⅱ'} ${Math.floor(s/60)}:${String(s%60).padStart(2,'0')} · ${t.mode === 'focus' ? 'Focus' : 'Break'}`; } }
  }
  function init() { if (interval) return; interval = setInterval(tick, 500); setTimeout(tick, 100); }
  UT.Focus = { get, remaining, start, pause, resume, reset, completeIfDue, tick, init };
})(globalThis.UT = globalThis.UT || {});
