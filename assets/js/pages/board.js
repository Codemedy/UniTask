/* UniTask — Kanban board for the Tasks page
 * Three columns (To do / In progress / Done). Cards are dragged between columns with
 * the mouse, with a finger (press and hold), or moved with Shift + ← / → on the keyboard.
 * Moving a card only changes the task's status, so the list view and the board always agree.
 */
(function (UT) {
  'use strict';

  const { U, DB, UI } = UT;
  const esc = U.esc;
  const COLUMNS = [['todo', 'To do'], ['in_progress', 'In progress'], ['done', 'Done']];
  const ORDER = COLUMNS.map((c) => c[0]);
  let justMoved = null;

  function card(t, courses, subsByTask) {
    const c = courses.get(t.courseId);
    const subs = subsByTask.get(t.id) || [];
    const subDone = subs.filter((s) => s.done).length;
    return `
      <li class="kcard ${t.id === justMoved ? 'kcard-in' : ''}" data-id="${t.id}" tabindex="0" role="group"
          aria-label="${esc(t.title)}. Enter to edit, Shift and arrow keys to move" style="--course:${c ? esc(c.color) : 'var(--border-strong)'}">
        <div class="kcard-top">${UI.priorityBadge(t.priority)}${UI.dueBadge(t)}</div>
        <p class="kcard-title">${esc(t.title)}</p>
        ${t.description ? `<p class="kcard-desc">${esc(t.description)}</p>` : ''}
        <div class="kcard-foot">
          ${UI.courseChip(c)}
          ${subs.length ? `<span class="kcard-subs" title="Subtasks"><span class="subprog"><i style="width:${U.pct(subDone, subs.length)}%"></i></span>${subDone}/${subs.length}</span>` : ''}
        </div>
        <label class="field board-move"><span class="tiny">Move to</span>
          <select data-status-task="${esc(t.id)}" aria-label="Status of ${esc(t.title)}">${COLUMNS.map(([v,l]) => `<option value="${v}" ${v===t.status?'selected':''}>${l}</option>`).join('')}</select>
        </label>
      </li>`;
  }

  function render(el, tasks) {
    const courses = DB.index('courses');
    const subsByTask = new Map();
    DB.all('subtasks').forEach((x) => subsByTask.set(x.taskId, (subsByTask.get(x.taskId) || []).concat(x)));
    el.innerHTML = `<div class="board">${COLUMNS.map(([status, label]) => {
      const list = tasks.filter((t) => t.status === status);
      return `
        <section class="kcol kcol-${status}" data-status="${status}">
          <header class="kcol-head"><span class="kcol-dot"></span><h3>${label}</h3><span class="count">${list.length}</span>
            ${status === 'todo' ? `<button type="button" class="icon-btn icon-btn-sm" data-new aria-label="Add task">${UI.icon('plus')}</button>` : ''}</header>
          <ul class="kcol-list">${list.map((t) => card(t, courses, subsByTask)).join('')}</ul>
          <p class="kcol-empty">${status === 'done' ? 'Drop finished work here' : 'Drag a card here'}</p>
        </section>`;
    }).join('')}</div>`;
    justMoved = null;
  }

  function move(id, status) {
    const t = DB.get('tasks', id);
    if (!t || t.status === status) return;
    justMoved = id;
    DB.update('tasks', id, { status });
    UI.toast(status === 'done' ? 'Nice! Task completed' : `Moved to “${COLUMNS.find((c) => c[0] === status)[1]}”`, 'success');
  }

  /* ---------- drag & drop with pointer events (mouse, pen and touch) ---------- */
  function bind(el) {
    let drag = null;
    let droppedAt = 0; // a drag ends with a click on the card: ignore it so the editor does not open

    const columnAt = (x, y) => {
      const hit = document.elementFromPoint(x, y);
      return hit && hit.closest('.kcol');
    };
    const highlight = (col) => el.querySelectorAll('.kcol').forEach((c) => c.classList.toggle('drop-target', c === col));

    function start(d) {
      const r = d.card.getBoundingClientRect();
      d.dx = d.x - r.left; d.dy = d.y - r.top;
      d.ghost = d.card.cloneNode(true);
      d.ghost.classList.add('kcard-ghost');
      d.ghost.style.width = `${r.width}px`;
      document.body.appendChild(d.ghost);
      d.card.classList.add('kcard-placeholder');
      document.body.classList.add('is-dragging');
      d.active = true;
      if (navigator.vibrate && d.touch) navigator.vibrate(12);
    }
    function follow(d, x, y) {
      d.ghost.style.transform = `translate(${x - d.dx}px, ${y - d.dy}px) rotate(2.5deg)`;
      highlight(columnAt(x, y));
    }
    function end(commit, x, y) {
      const d = drag;
      drag = null;
      clearTimeout(d.timer);
      if (!d.active) return;
      const col = commit && columnAt(x, y);
      d.ghost.remove();
      d.card.classList.remove('kcard-placeholder');
      document.body.classList.remove('is-dragging');
      highlight(null);
      droppedAt = Date.now();
      if (col) move(d.card.dataset.id, col.dataset.status);
    }

    el.addEventListener('change', (e) => {
      if (!e.target.matches('[data-status-task]')) return;
      const id = e.target.dataset.statusTask;
      move(id, e.target.value);
      el.querySelector('[data-status-task="' + CSS.escape(id) + '"]')?.focus();
    });
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.board-move')) return;
      const c = e.target.closest('.kcard');
      if (!c || e.button > 0 || drag) return;
      drag = { card: c, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', active: false };
      c.setPointerCapture(e.pointerId); // keep receiving moves even when the pointer leaves the card
      // on touch screens a drag starts after a short press so the board can still be scrolled
      if (drag.touch) drag.timer = setTimeout(() => { if (drag) { start(drag); follow(drag, drag.x, drag.y); } }, 260);
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (!drag.active) {
        const far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6;
        if (far && drag.touch) { clearTimeout(drag.timer); drag = null; return; } // it was a scroll
        if (!far) return;
        start(drag);
      }
      follow(drag, e.clientX, e.clientY);
    });
    el.addEventListener('pointerup', (e) => { if (drag) end(true, e.clientX, e.clientY); });
    el.addEventListener('pointercancel', () => { if (drag) end(false); });
    // stop the page from scrolling while a card is held on a touch screen
    el.addEventListener('touchmove', (e) => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
    el.addEventListener('contextmenu', (e) => { if (e.target.closest('.kcard')) e.preventDefault(); });

    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-new]')) return UT.openTaskEditor(null);
      if (e.target.closest('.board-move')) return;
      const c = e.target.closest('.kcard');
      if (c && Date.now() - droppedAt > 300) UT.openTaskEditor(DB.get('tasks', c.dataset.id));
    });

    el.addEventListener('keydown', (e) => {
      if (e.target.closest('.board-move')) return;
      const c = e.target.closest('.kcard');
      if (!c) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); UT.openTaskEditor(DB.get('tasks', c.dataset.id)); return; }
      if (!e.shiftKey || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      e.preventDefault();
      const i = ORDER.indexOf(c.closest('.kcol').dataset.status) + (e.key === 'ArrowRight' ? 1 : -1);
      if (i < 0 || i >= ORDER.length) return;
      move(c.dataset.id, ORDER[i]);
      const moved = el.querySelector(`.kcard[data-id="${c.dataset.id}"]`);
      if (moved) moved.focus();
    });
  }

  UT.Board = { render, bind, COLUMNS };
})(globalThis.UT = globalThis.UT || {});
