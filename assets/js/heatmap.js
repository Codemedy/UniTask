/* UniTask — activity heatmap and streaks (Progress page)
 * A day counts as active when a task was completed or a focus session was done.
 * The pure helpers (activityByDay, streaks) are unit-tested in tests/heatmap.test.js.
 */
(function (UT) {
  'use strict';

  const { U } = UT;
  const WEEKS = 26;

  /** {'YYYY-MM-DD': {tasks, minutes}} from completed tasks and focus sessions (local dates). */
  function activityByDay(tasks, sessions) {
    const out = {};
    const day = (iso) => (out[iso] = out[iso] || { tasks: 0, minutes: 0 });
    tasks.forEach((t) => { if (t.completedAt) day(U.toISODate(new Date(t.completedAt))).tasks += 1; });
    sessions.forEach((s) => { day(U.toISODate(new Date(s.startedAt))).minutes += s.minutes; });
    return out;
  }

  /** Current streak (still alive if today is not active yet but yesterday was), longest streak, active days. */
  function streaks(byDay, todayIso) {
    const active = Object.keys(byDay).filter((d) => byDay[d].tasks || byDay[d].minutes).sort();
    let longest = 0;
    let run = 0;
    let prev = null;
    active.forEach((d) => {
      run = prev && U.toISODate(U.addDays(U.parseDate(prev), 1)) === d ? run + 1 : 1;
      longest = Math.max(longest, run);
      prev = d;
    });
    const has = new Set(active);
    let current = 0;
    let cursor = U.parseDate(todayIso);
    if (!has.has(todayIso)) cursor = U.addDays(cursor, -1);
    while (has.has(U.toISODate(cursor))) { current++; cursor = U.addDays(cursor, -1); }
    return { current, longest, activeDays: active.length };
  }

  /** 0…4 intensity: one completed task ≈ one 25-minute focus round */
  const level = (d) => {
    const score = d ? d.tasks + d.minutes / 25 : 0;
    return score === 0 ? 0 : score < 1.5 ? 1 : score < 3 ? 2 : score < 5 ? 3 : 4;
  };
  function describe(iso, d) {
    const parts = [];
    if (d && d.tasks) parts.push(U.plural(d.tasks, 'task') + ' done');
    if (d && d.minutes) parts.push(`${d.minutes} min focus`);
    return `${U.formatDate(iso, { weekday: true })}: ${parts.join(', ') || 'no activity'}`;
  }

  function render(tasks, sessions) {
    const byDay = activityByDay(tasks, sessions);
    const today = U.today();
    const todayIso = U.toISODate(today);
    const s = streaks(byDay, todayIso);
    // the grid starts on the Monday WEEKS-1 weeks before this week's Monday
    const start = U.addDays(today, -(U.isoWeekday(today) - 1) - (WEEKS - 1) * 7);
    let cells = '';
    let months = '';
    let lastMonth = -1;
    for (let w = 0; w < WEEKS; w++) {
      const monday = U.addDays(start, w * 7);
      if (monday.getMonth() !== lastMonth && U.addDays(monday, 6).getDate() >= 7) {
        months += `<span style="grid-column:${w + 1}">${U.MONTH_SHORT[monday.getMonth()]}</span>`;
        lastMonth = monday.getMonth();
      }
      for (let i = 0; i < 7; i++) {
        const date = U.addDays(monday, i);
        const iso = U.toISODate(date);
        if (date > today) { cells += '<i class="hm-cell hm-future"></i>'; continue; }
        const d = byDay[iso];
        cells += `<i class="hm-cell hm-${level(d)} ${iso === todayIso ? 'hm-today' : ''}" data-tip="${U.esc(describe(iso, d))}"></i>`;
      }
    }
    return `
      <section class="card heat-card">
        <div class="heat-head">
          <h2 class="card-title">Study activity <span class="muted small">last ${WEEKS} weeks</span></h2>
          <div class="streaks">
            <div class="streak-main ${s.current ? 'is-on' : ''}"><span class="flame" aria-hidden="true"></span><b>${s.current}</b><span>day streak</span></div>
            <div><b>${s.longest}</b><span>longest</span></div>
            <div><b>${s.activeDays}</b><span>active days</span></div>
          </div>
        </div>
        <div class="heat-scroll">
          <div class="heatmap" style="--weeks:${WEEKS}" role="img" aria-label="Activity per day: ${s.activeDays} active days, current streak ${s.current} days">
            <div class="hm-months">${months}</div>
            <div class="hm-days"><span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span></div>
            <div class="hm-grid">${cells}</div>
          </div>
        </div>
        <div class="hm-legend"><span>Less</span>${[0, 1, 2, 3, 4].map((l) => `<i class="hm-cell hm-${l}"></i>`).join('')}<span>More</span>
          <span class="muted hm-note">A day counts when you complete a task or finish a focus session.</span></div>
      </section>`;
  }

  UT.Heatmap = { activityByDay, streaks, render };
})(globalThis.UT = globalThis.UT || {});
