/* UniTask — focus timer engine (Pomodoro)
 * Focus → short break, and a long break after every 4th focus round. The timer is stored
 * as an end timestamp, so it keeps the right time across page changes, reloads and a
 * sleeping laptop. Every finished focus round becomes a row in the focusSessions table.
 * A small pill in the top bar shows the countdown on every page.
 */
(function (UT) {
  'use strict';

  const { U, DB, UI } = UT;
  const MIN = 60000;
  const BREAK = { short: 5, long: 15 };
  const ROUNDS = 4;
  const listeners = new Set();
  let state = null;
  let timer = null;

  const idle = (extra) => Object.assign({ phase: 'idle', running: false, endsAt: null, left: 25 * MIN, total: 25 * MIN, focusMinutes: 25, taskId: null, startedAt: null, round: 0 }, extra);
  const key = () => DB.key('focus');
  function load() {
    try { state = Object.assign(idle(), JSON.parse(localStorage.getItem(key()) || '{}')); } catch (e) { state = idle(); }
  }
  function save() { try { localStorage.setItem(key(), JSON.stringify(state)); } catch (e) { /* storage blocked */ } }

  const remaining = () => (state.running ? Math.max(0, state.endsAt - Date.now()) : state.left);
  const clock = (ms) => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

  function chime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [660, 880, 990].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = f;
        o.type = 'sine';
        const t = ctx.currentTime + i * 0.18;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.55);
      });
      setTimeout(() => ctx.close(), 1500);
    } catch (e) { /* audio not available */ }
  }

  /** Store the focused time as a session (at least one minute counts). */
  function record(ms) {
    const minutes = Math.floor(ms / MIN);
    if (minutes < 1) return;
    const task = state.taskId && DB.get('tasks', state.taskId);
    if (state.sessionId && DB.get('focusSessions', state.sessionId)) return;
    DB.insert('focusSessions', {
      id: state.sessionId, taskId: task ? task.id : null, courseId: task ? task.courseId : null,
      title: state.title || task?.title || 'Independent study', minutes, startedAt: state.startedAt,
      endedAt: new Date(state.running ? Math.min(Date.now(), state.endsAt) : Date.now()).toISOString()
    }, { keepId: true });
  }

  function emit() {
    renderPill();
    listeners.forEach((fn) => fn(state, remaining()));
  }
  function tick() {
    if (state.running && remaining() <= 0) finish();
    emit();
  }
  function run(phase, minutes) {
    if (phase === 'focus') {
      state.sessionId = U.uid('fcs');
      state.title = DB.get('tasks', state.taskId)?.title || 'Independent study';
    }
    state.phase = phase;
    state.total = minutes * MIN;
    state.left = state.total;
    state.endsAt = Date.now() + state.total;
    state.startedAt = new Date().toISOString();
    state.running = true;
    save();
    clearInterval(timer);
    timer = setInterval(tick, 500);
    emit();
  }

  /** Another tab already finished this round (same saved timer, newer state): follow it, don't record twice. */
  function finishedElsewhere() {
    const mine = state;
    load();
    if (state.phase === mine.phase && state.endsAt === mine.endsAt) return false;
    clearInterval(timer);
    if (state.running) timer = setInterval(tick, 500);
    return true;
  }

  function finish() {
    if (DB.persistent && finishedElsewhere()) return;
    chime();
    if (state.phase === 'focus') {
      record(state.total);
      state.round += 1;
      const long = state.round % ROUNDS === 0;
      const msg = long ? `Great work — ${ROUNDS} rounds done! Take a ${BREAK.long}-minute break.` : `Focus round done. Take a ${BREAK.short}-minute break.`;
      UI.toast(msg, 'success');
      UT.Notify.showSystem(UT.I18n.t('UniTask focus'), UT.I18n.t(msg), 'unitask-focus', 'focus');
      run('break', long ? BREAK.long : BREAK.short);
    } else {
      UI.toast('Break is over — ready for the next round?');
      UT.Notify.showSystem(UT.I18n.t('UniTask focus'), UT.I18n.t('Break is over — ready for the next round?'), 'unitask-focus', 'focus');
      stop();
    }
  }

  function reset() {
    clearInterval(timer);
    state = idle();
    save();
    emit();
  }

  function stop() {
    if (state.phase === 'focus') record(state.total - remaining());
    clearInterval(timer);
    const m = state.focusMinutes;
    state = idle({ focusMinutes: m, left: m * MIN, total: m * MIN, taskId: state.taskId, round: state.round });
    save();
    emit();
  }

  /* ---------- top bar pill ---------- */
  function renderPill() {
    const pill = UI.$('#focus-pill');
    if (!pill) return;
    const active = state.phase !== 'idle';
    pill.hidden = !active || location.hash.startsWith('#/focus');
    if (!active) return;
    const pct = 1 - remaining() / state.total;
    pill.className = `focus-pill ${state.phase === 'break' ? 'is-break' : ''} ${state.running ? '' : 'is-paused'}`;
    pill.style.setProperty('--p', pct.toFixed(3));
    pill.querySelector('b').textContent = clock(remaining());
    pill.querySelector('span').textContent = state.running ? (state.phase === 'focus' ? 'Focus' : 'Break') : 'Paused';
  }

  UT.Focus = {
    ROUNDS,
    clock,
    get state() { return state; },
    remaining,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    reset,
    startBreak() { if (state.phase === 'idle') run('break', BREAK.short); },
    setMinutes(m) {
      if (!Number.isInteger(m) || m < 1 || m > 120) throw new Error('Choose 1 to 120 minutes');
      if (state.phase !== 'idle') return; state.focusMinutes = m; state.left = state.total = m * MIN; save(); emit(); },
    setTask(id) {
      if (id && !DB.get('tasks', id)) throw new Error('The selected task no longer exists');
      state.taskId = id || null; save(); emit(); },
    start() {
      if (state.phase !== 'idle') throw new Error('Finish or reset the current timer first');
      run('focus', state.focusMinutes);
    },
    pause() { if (!state.running) return; state.left = remaining(); state.running = false; clearInterval(timer); save(); emit(); },
    resume() { if (state.running || state.phase === 'idle') return; state.endsAt = Date.now() + state.left; state.running = true; save(); timer = setInterval(tick, 500); emit(); },
    stop,
    skipBreak() { if (state.phase === 'break') stop(); },

    /** Focused minutes per local day, as {'YYYY-MM-DD': minutes}. */
    minutesByDay() {
      const out = {};
      DB.all('focusSessions').forEach((s) => { const d = U.toISODate(new Date(s.startedAt)); out[d] = (out[d] || 0) + s.minutes; });
      return out;
    },

    init() {
      load();
      DB.subscribe(evt => {
        if (evt.table === '*' && (evt.action === 'import' || evt.action === 'reset')) reset();
      });
      UI.$('.topbar-title').insertAdjacentHTML('afterend',
        '<a class="focus-pill" id="focus-pill" href="#/focus" hidden aria-label="Focus timer"><i></i><b></b><span></span></a>');
      addEventListener('hashchange', renderPill);
      // keep several open tabs on one timer
      addEventListener('storage', (e) => {
        if (e.key !== key()) return;
        load();
        clearInterval(timer);
        if (state.running) timer = setInterval(tick, 500);
        emit();
      });
      if (state.running) {
        if (remaining() > 0) timer = setInterval(tick, 500);
        else { // finished while the app was closed: stop() still saves a focus round
          if (state.phase === 'focus') state.round += 1;
          stop();
        }
      }
      emit();
    }
  };
})(globalThis.UT = globalThis.UT || {});
