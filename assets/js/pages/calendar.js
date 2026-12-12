/* UniTask — pages/calendar.js
 * Month view: deadlines on their day (coloured by course) and the weekly classes,
 * a details panel for the selected day, and export of everything to an .ics file
 * that Google Calendar, Apple Calendar and Outlook can import.
 */
(function (UT) {
  'use strict';

  const { U, DB, UI } = UT;
  const esc = U.esc;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MAX_CHIPS = 3;
  const state = { month: null, selected: null }; // month = first day of the shown month (Date)

  function monthGrid(first) {
    const start = U.addDays(first, 1 - U.isoWeekday(first));
    const weeks = Math.ceil((U.isoWeekday(first) - 1 + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7);
    return Array.from({ length: weeks * 7 }, (_, i) => U.addDays(start, i));
  }

  function dayItems(iso, tasksByDay, classesByDay) {
    return { blocks: DB.all('studyBlocks', { where: b => b.date === iso, sort: (a,b) => a.startTime.localeCompare(b.startTime) }), tasks: tasksByDay.get(iso) || [], classes: classesByDay.get(U.isoWeekday(U.parseDate(iso))) || [] };
  }

  function chip(t, courses) {
    const c = courses.get(t.courseId);
    return `<span class="cal-chip ${t.status === 'done' ? 'is-done' : ''}" style="--course:${c ? esc(c.color) : 'var(--border-strong)'}">${t.dueTime ? `<em>${t.dueTime}</em>` : ''}${esc(t.title)}</span>`;
  }

  function details(iso, items, courses) {
    const d = U.parseDate(iso);
    const isPast = iso < U.todayISO();
    return `
      <div class="cal-detail-head">
        <div><h3>${U.formatDate(iso, { weekday: true })}</h3>
          <p class="muted small">${U.plural(items.tasks.length, 'deadline')} · ${U.plural(items.classes.length, 'class', 'classes')}</p></div>
        ${isPast ? '' : `<button type="button" class="btn btn-primary btn-sm" data-new-day="${iso}">${UI.icon('plus')}Task</button>`}
      </div>
      ${items.classes.length ? `<h4 class="cal-sub">Classes</h4><ul class="cal-classes">${items.classes.map((k) => {
        const c = courses.get(k.courseId);
        return `<li style="--course:${c ? esc(c.color) : 'var(--border-strong)'}"><span class="cal-time">${k.startTime}–${k.endTime}</span><span><b>${esc(c ? c.name : 'Class')}</b><small class="muted">${U.capitalize(k.kind)}${k.location ? ` · ${esc(k.location)}` : ''}</small></span></li>`;
      }).join('')}</ul>` : ''}
      ${items.blocks.length ? `<h4 class="cal-sub">Study blocks</h4><ul class="cal-classes">${items.blocks.map(b =>
        `<li style="--course:var(--accent)"><span class="cal-time">${b.startTime}–${b.endTime}</span><button type="button" class="text-button" translate="no" data-study-id="${esc(b.id)}">${esc(b.title)}</button></li>`).join('')}</ul>` : ''}
      <h4 class="cal-sub">Deadlines</h4>
      ${items.tasks.length ? `<ul class="task-list cal-tasks">${items.tasks.map((t) => UT.taskRow(t, courses, new Map())).join('')}</ul>`
        : `<p class="muted small cal-none">${d.getDay() === 0 || d.getDay() === 6 ? 'Nothing due — enjoy the weekend.' : 'Nothing due on this day.'}</p>`}`;
  }

  let root = null;
  const page = {
    title: 'Calendar',
    subtitle: () => 'Deadlines and classes by month',
    actions: () => `<button class="btn btn-ghost" id="ics-export" title="Download an .ics file for Google Calendar, Apple Calendar or Outlook">${UI.icon('download')}<span>Export .ics</span></button>`,

    mount(view) {
      root = view;
      if (!state.month) { const t = U.today(); state.month = new Date(t.getFullYear(), t.getMonth(), 1); }
      if (!state.selected) state.selected = U.todayISO();
      view.innerHTML = '<div class="cal-layout"><section class="card cal-card" id="cal-month"></section><aside class="card cal-detail" id="cal-detail"></aside></div>';
      document.getElementById('ics-export').onclick = UT.Study.downloadCalendar;
      view.addEventListener('click', (e) => {
        const study = e.target.closest('[data-study-id]');
        if (study) return UT.openStudyEditor(DB.get('studyBlocks', study.dataset.studyId));
        const nav = e.target.closest('[data-nav]');
        if (nav) {
          const step = Number(nav.dataset.nav);
          const t = U.today();
          state.month = step ? new Date(state.month.getFullYear(), state.month.getMonth() + step, 1) : new Date(t.getFullYear(), t.getMonth(), 1);
          if (!step) state.selected = U.todayISO();
          return page.update();
        }
        const day = e.target.closest('[data-day]');
        if (day) {
          state.selected = day.dataset.day;
          const d = U.parseDate(state.selected);
          if (d.getMonth() !== state.month.getMonth()) state.month = new Date(d.getFullYear(), d.getMonth(), 1);
          return page.update();
        }
        const add = e.target.closest('[data-new-day]');
        if (add) UT.openTaskEditor(null, { dueDate: add.dataset.newDay });
      });
      view.addEventListener('keydown', (e) => {
        const day = e.target.closest('[data-day]');
        if (!day || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        state.selected = U.toISODate(U.addDays(U.parseDate(day.dataset.day), move));
        const d = U.parseDate(state.selected);
        state.month = new Date(d.getFullYear(), d.getMonth(), 1);
        page.update();
        root.querySelector(`[data-day="${state.selected}"]`).focus();
      });
      UT.bindTaskRows(view.querySelector('#cal-detail'));
      page.update();
    },

    update() {
      const courses = DB.index('courses');
      const tasksByDay = new Map();
      DB.all('tasks', { where: (t) => t.dueDate, sort: (a, b) => (a.dueTime || '99').localeCompare(b.dueTime || '99') })
        .forEach((t) => tasksByDay.set(t.dueDate, (tasksByDay.get(t.dueDate) || []).concat(t)));
      const classesByDay = new Map();
      DB.all('classes', { sort: (a, b) => a.startTime.localeCompare(b.startTime) })
        .forEach((k) => classesByDay.set(k.day, (classesByDay.get(k.day) || []).concat(k)));

      const today = U.todayISO();
      const m = state.month.getMonth();
      const due = [...tasksByDay.entries()].filter(([d]) => U.parseDate(d).getMonth() === m && U.parseDate(d).getFullYear() === state.month.getFullYear())
        .reduce((s, [, l]) => s + l.filter((t) => t.status !== 'done').length, 0);
      const cells = monthGrid(state.month).map((date) => {
        const iso = U.toISODate(date);
        const it = dayItems(iso, tasksByDay, classesByDay);
        const open = it.tasks.filter((t) => t.status !== 'done');
        const overdue = iso < today && open.length;
        const cls = ['cal-day', date.getMonth() !== m && 'is-out', iso === today && 'is-today', iso === state.selected && 'is-selected', U.isoWeekday(date) > 5 && 'is-weekend', overdue && 'has-overdue'].filter(Boolean).join(' ');
        return `<button type="button" class="${cls}" data-day="${iso}" aria-pressed="${iso === state.selected}"
            aria-label="${esc(U.formatDate(iso, { weekday: true }))}: ${U.plural(it.tasks.length, 'deadline')}, ${U.plural(it.classes.length, 'class', 'classes')}">
          <span class="cal-num">${date.getDate()}${it.blocks.length ? '<i class="study-marker" aria-hidden="true"></i>' : ''}</span>
          ${it.classes.length ? `<span class="cal-dots" aria-hidden="true">${it.classes.slice(0, 4).map((k) => `<i style="background:${esc((courses.get(k.courseId) || {}).color || 'var(--text-muted)')}"></i>`).join('')}</span>` : ''}
          <span class="cal-chips">${it.tasks.slice(0, MAX_CHIPS).map((t) => chip(t, courses)).join('')}${it.tasks.length > MAX_CHIPS ? `<span class="cal-more">+${it.tasks.length - MAX_CHIPS} more</span>` : ''}</span>
          ${it.tasks.length ? `<span class="cal-count" aria-hidden="true">${it.tasks.length}</span>` : ''}
        </button>`;
      }).join('');

      root.querySelector('#cal-month').innerHTML = `
        <header class="cal-head">
          <h2>${MONTHS[m]} <span>${state.month.getFullYear()}</span></h2>
          <span class="muted small cal-summary">${U.plural(due, 'open deadline')}</span>
          <div class="cal-nav">
            <button type="button" class="icon-btn" data-nav="-1" aria-label="Previous month"><svg class="icon flip"><use href="#i-chevron"/></svg></button>
            <button type="button" class="btn btn-ghost btn-sm" data-nav="0">Today</button>
            <button type="button" class="icon-btn" data-nav="1" aria-label="Next month"><svg class="icon"><use href="#i-chevron"/></svg></button>
          </div>
        </header>
        <div class="cal-weekdays" aria-hidden="true">${U.DAY_SHORT.map((d) => `<span>${d}</span>`).join('')}</div>
        <div class="cal-grid">${cells}</div>`;
      root.querySelector('#cal-detail').innerHTML = details(state.selected, dayItems(state.selected, tasksByDay, classesByDay), courses);
    }
  };

  UT.pages = UT.pages || {};
  UT.pages.calendar = page;
})(globalThis.UT = globalThis.UT || {});
