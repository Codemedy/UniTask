/* UniTask — pages/focus.js
 * The focus (Pomodoro) timer: a large dial, a task to focus on, and study-time statistics
 * built from the focusSessions table. The timer itself lives in focus.js and keeps
 * running while other pages are open.
 */
(function (UT) {
  'use strict';

  const { U, DB, UI } = UT;
  const esc = U.esc;
  const PRESETS = [15, 25, 45, 60];
  const R = 120;
  const LEN = 2 * Math.PI * R;

  const hm = (min) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}` : `${min} min`);

  function dial() {
    return `
      <div class="focus-dial">
        <svg viewBox="0 0 280 280" aria-hidden="true">
          <defs><linearGradient id="focus-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--f1)"/><stop offset="1" stop-color="var(--f2)"/></linearGradient></defs>
          <circle cx="140" cy="140" r="${R}" class="focus-track"/>
          <circle cx="140" cy="140" r="${R}" class="focus-arc" stroke-dasharray="${LEN}" stroke-dashoffset="${LEN}"/>
        </svg>
        <div class="focus-center">
          <span class="focus-phase" id="focus-phase"></span>
          <b class="focus-time" id="focus-time" role="timer" aria-live="off"></b>
          <span class="focus-rounds" id="focus-rounds"></span>
        </div>
      </div>`;
  }

  function controls(st) {
    const btn = (act, label, cls = 'btn-ghost', ic = '') => `<button type="button" class="btn ${cls}" data-act="${act}">${ic ? UI.icon(ic) : ''}${label}</button>`;
    if (st.phase === 'idle') return btn('start', 'Start focus', 'btn-primary btn-lg') + btn('break', '5-minute break');
    const main = st.running ? btn('pause', 'Pause', 'btn-primary btn-lg') : btn('resume', 'Resume', 'btn-primary btn-lg');
    return main + (st.phase === 'break' ? btn('skip', 'Skip break') : btn('stop', 'Finish early')) + btn('reset', 'Reset');
  }

  function taskOptions(selected) {
    const open = DB.all('tasks', { where: (t) => t.status !== 'done', sort: (a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9') });
    return `<option value="">Just focus (no task)</option>${open.map((t) => `<option value="${t.id}" ${t.id === selected ? 'selected' : ''}>${esc(t.title)}</option>`).join('')}`;
  }

  /* ---------- statistics ---------- */
  function stats() {
    const history = DB.all('focusSessions', { sort: (a, b) => (b.endedAt || b.startedAt).localeCompare(a.endedAt || a.startedAt) }).slice(0, 8);
    const byDay = UT.Focus.minutesByDay();
    const today = U.todayISO();
    const days = Array.from({ length: 7 }, (_, i) => U.isoPlusDays(i - 6));
    const week = days.reduce((s, d) => s + (byDay[d] || 0), 0);
    const max = Math.max(30, ...days.map((d) => byDay[d] || 0));
    let streak = 0;
    for (let i = byDay[today] ? 0 : 1; byDay[U.isoPlusDays(-i)]; i++) streak++;

    const since = U.isoPlusDays(-29);
    const courses = DB.index('courses');
    const perCourse = new Map();
    DB.all('focusSessions').forEach((s) => {
      if (U.toISODate(new Date(s.startedAt)) < since) return;
      perCourse.set(s.courseId || '', (perCourse.get(s.courseId || '') || 0) + s.minutes);
    });
    const rows = [...perCourse.entries()].sort((a, b) => b[1] - a[1]);
    const top = rows.length ? rows[0][1] : 1;

    return `
      <div class="card focus-kpis">
        <div><b>${hm(byDay[today] || 0)}</b><span>today</span></div>
        <div><b>${hm(week)}</b><span>last 7 days</span></div>
        <div><b>${U.plural(streak, 'day')}</b><span>focus streak</span></div>
      </div>
      <div class="card">
        <h3 class="card-title">Focused minutes, last 7 days</h3>
        <div class="fbars" role="table" aria-label="Focused minutes per day">
          ${days.map((d) => {
            const m = byDay[d] || 0;
            return `<div class="fbar ${d === today ? 'is-today' : ''}" role="row" data-tip="${esc(U.formatDate(d))}: ${hm(m)}">
              <span class="fbar-val" role="cell">${m || ''}</span>
              <span class="fbar-track"><i style="height:${(m / max) * 100}%"></i></span>
              <span class="fbar-day" role="rowheader">${U.DAY_SHORT[(new Date(d + 'T12:00').getDay() + 6) % 7]}</span>
            </div>`;
          }).join('')}
        </div>
      </div>
      <div class="card">
        <h3 class="card-title">By course, last 30 days</h3>
        ${rows.length ? `<ul class="fcourses">${rows.map(([id, m]) => {
          const c = courses.get(id);
          return `<li style="--course:${c ? esc(c.color) : 'var(--border-strong)'}"><span class="fc-name">${c ? esc(c.name) : 'No course'}</span><span class="fc-min">${hm(m)}</span>
            <span class="fc-bar"><i style="width:${(m / top) * 100}%"></i></span></li>`;
        }).join('')}</ul>` : '<p class="muted">Finish a focus round to see where your time goes.</p>'}
      </div>
      <section class="card"><h3 class="card-title">Recent sessions</h3>
        ${history.length ? `<ul class="focus-history">${history.map(s => {
          const label = s.title || DB.get('tasks', s.taskId)?.title || courses.get(s.courseId)?.name || 'Independent study';
          return `<li><div><b translate="no">${esc(label)}</b><small class="muted">${esc(U.formatDateTime(s.endedAt || s.startedAt))}</small></div><span class="pill">${hm(s.minutes)}</span></li>`;
        }).join('')}</ul>` : '<p class="muted">No sessions yet. Complete a timer to start your history.</p>'}
      </section>`;
  }

  let els = null;
  let unsubscribe = null;
  let lastControls = '';

  function paint(st, left) {
    if (!els || !els.root.isConnected) { if (unsubscribe) unsubscribe(); unsubscribe = null; return; }
    const total = st.total || 1;
    els.arc.style.strokeDashoffset = st.phase === 'idle' ? LEN : LEN * (left / total);
    els.root.dataset.phase = st.phase;
    els.root.classList.toggle('is-paused', st.phase !== 'idle' && !st.running);
    els.time.textContent = UT.Focus.clock(left);
    els.phase.textContent = st.phase === 'idle' ? 'Ready' : st.phase === 'break' ? (st.running ? 'Break' : 'Break · paused') : (st.running ? 'Focus' : 'Paused');
    const r = st.round % UT.Focus.ROUNDS;
    els.rounds.innerHTML = Array.from({ length: UT.Focus.ROUNDS }, (_, i) => `<i class="${i < r ? 'on' : ''}"></i>`).join('');
    els.rounds.setAttribute('aria-label', `${r} of ${UT.Focus.ROUNDS} rounds before a long break`);
    const ctl = controls(st);
    if (ctl !== lastControls) { els.controls.innerHTML = ctl; lastControls = ctl; }
    els.presets.querySelectorAll('button').forEach((b) => {
      b.disabled = st.phase !== 'idle';
      b.setAttribute('aria-pressed', Number(b.dataset.min) === st.focusMinutes);
    });
    els.task.disabled = st.phase === 'focus';
  }

  const page = {
    title: 'Focus',
    subtitle: () => 'Pomodoro timer · 4 rounds, then a long break',

    mount(view) {
      const st = UT.Focus.state;
      lastControls = '';
      view.innerHTML = `
        <div class="focus-layout">
          <section class="card focus-main" id="focus-main">
            <div class="segmented focus-presets" role="group" aria-label="Focus length">
              ${PRESETS.map((m) => `<button type="button" data-min="${m}">${m} min</button>`).join('')}
            </div>
            ${dial()}
            <label class="field focus-task"><span>Working on</span><select id="focus-task">${taskOptions(st.taskId)}</select></label>
            <div class="focus-controls" id="focus-controls"></div>
            <p class="muted tiny focus-hint">The timer keeps running on other pages — watch it in the top bar.</p>
          </section>
          <aside class="focus-side" id="focus-stats"></aside>
        </div>`;
      els = {
        root: view.querySelector('#focus-main'),
        arc: view.querySelector('.focus-arc'),
        time: view.querySelector('#focus-time'),
        phase: view.querySelector('#focus-phase'),
        rounds: view.querySelector('#focus-rounds'),
        controls: view.querySelector('#focus-controls'),
        presets: view.querySelector('.focus-presets'),
        task: view.querySelector('#focus-task'),
        stats: view.querySelector('#focus-stats')
      };
      els.presets.addEventListener('click', (e) => { const b = e.target.closest('[data-min]'); if (b) UT.Focus.setMinutes(Number(b.dataset.min)); });
      els.task.addEventListener('change', (e) => UT.Focus.setTask(e.target.value));
      els.controls.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'reset') {
          const current = UT.Focus.state;
          const phase = current.phase;
          if (await UI.confirm({ title: 'Discard this timer?', message: 'This unfinished session will not be added to your history.', confirmLabel: 'Discard' }) && UT.Focus.state === current && current.phase === phase) UT.Focus.reset();
          return;
        }
        ({ break: UT.Focus.startBreak, start: UT.Focus.start, pause: UT.Focus.pause, resume: UT.Focus.resume, stop: UT.Focus.stop, skip: UT.Focus.skipBreak })[b.dataset.act]();
      });
      if (unsubscribe) unsubscribe();
      unsubscribe = UT.Focus.subscribe(paint);
      paint(st, UT.Focus.remaining());
      page.update();
    },

    update() {
      els.stats.innerHTML = stats();
      if (UT.Focus.state.phase !== 'focus') {
        const sel = els.task.value;
        els.task.innerHTML = taskOptions(sel);
      }
    }
  };

  UT.pages = UT.pages || {};
  UT.pages.focus = page;
})(globalThis.UT = globalThis.UT || {});
