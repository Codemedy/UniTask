/* UniTask — pages/grades.js
 * Marks per course, the course average with its letter, the credit-weighted GPA,
 * and "what do I need on the rest to get an A?" for every course.
 */
(function (UT) {
  'use strict';

  const { U, DB, UI, Grades: G } = UT;
  const esc = U.esc;
  const TARGETS_KEY = () => DB.key('gradeTargets');
  const TARGET_OPTIONS = G.SCALE.filter(([min]) => min >= 50);

  function loadTargets() {
    try { return JSON.parse(localStorage.getItem(TARGETS_KEY()) || '{}'); } catch (e) { return {}; }
  }
  function saveTarget(courseId, min) {
    const all = loadTargets();
    all[courseId] = min;
    try { localStorage.setItem(TARGETS_KEY(), JSON.stringify(all)); } catch (e) { /* storage blocked */ }
  }
  const tone = (letter) => ({ A: 'a', B: 'b', C: 'c' })[letter[0]] || 'd';
  const fmt = (n) => (Math.round(n * 10) / 10).toString();

  function openMarkEditor(mark, courseId) {
    const isNew = !mark;
    const m = mark || { courseId: courseId || '', weight: 10 };
    UI.openModal({
      title: isNew ? 'New mark' : 'Edit mark',
      submitLabel: isNew ? 'Add mark' : 'Save changes',
      body: `
        ${UI.F.select('courseId', 'Course', UI.F.courseOptions(false), m.courseId, 'required')}
        ${UI.F.text('title', 'What was graded', m.title, 'placeholder="e.g. Midterm, Quiz 2, Lab 3" maxlength="80" required')}
        <div class="grid-2">
          ${UI.F.input('number', 'score', 'Score, %', m.score, 'min="0" max="100" step="0.1" required inputmode="decimal"')}
          ${UI.F.input('number', 'weight', 'Weight in the course, %', m.weight, 'min="0.5" max="100" step="0.5" required inputmode="decimal"')}
        </div>
        <p class="muted tiny">Weight = how much of the final course grade this counts for (e.g. midterm 30%, final exam 40%).</p>`,
      footerExtra: isNew ? '' : `<button type="button" class="btn btn-ghost btn-danger-text" id="mark-del">${UI.icon('trash')}Delete</button>`,
      onOpen(dialog) {
        const del = dialog.querySelector('#mark-del');
        if (del) del.addEventListener('click', () => { UI.closeModal(); UT.actions.remove('grades', m.id, m.title); });
      },
      onSubmit(values) {
        const others = DB.all('grades', { where: (g) => g.courseId === values.courseId && g.id !== m.id });
        const used = others.reduce((s, g) => s + g.weight, 0);
        if (used + Number(values.weight) > 100) {
          throw { errors: { weight: `Only ${fmt(100 - used)}% of this course is still ungraded` } };
        }
        if (isNew) DB.insert('grades', values); else DB.update('grades', m.id, values);
        UI.toast(isNew ? 'Mark added' : 'Mark saved', 'success');
      }
    });
  }

  function ring(gpa) {
    const r = 54;
    const len = 2 * Math.PI * r;
    const part = gpa === null ? 0 : gpa / 4;
    return `
      <svg class="gpa-ring" viewBox="0 0 128 128" role="img" aria-label="GPA ${gpa === null ? 'not available' : gpa.toFixed(2)} of 4">
        <defs><linearGradient id="gpa-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5aa5ff"/><stop offset="1" stop-color="#1c5cab"/></linearGradient></defs>
        <circle cx="64" cy="64" r="${r}" class="gpa-track"/>
        <circle cx="64" cy="64" r="${r}" class="gpa-value" stroke-dasharray="${len}" stroke-dashoffset="${len * (1 - part)}" style="--len:${len}"/>
        <text x="64" y="64" class="gpa-num">${gpa === null ? '—' : gpa.toFixed(2)}</text>
        <text x="64" y="86" class="gpa-of">of 4.00</text>
      </svg>`;
  }

  function hero(result) {
    const graded = result.perCourse.filter((p) => p.summary.grade);
    const avg = graded.length ? graded.reduce((s, p) => s + p.summary.current, 0) / graded.length : null;
    const best = graded.slice().sort((a, b) => b.summary.current - a.summary.current)[0];
    const letter = result.gpa === null ? null : G.SCALE.find(([, , pts]) => result.gpa >= pts - 0.005);
    return `
      <section class="card gpa-hero">
        ${ring(result.gpa)}
        <div class="gpa-info">
          <p class="gpa-kicker">Semester GPA ${letter ? `<span class="gletter g-${tone(letter[1])}">${letter[1]}</span>` : ''}</p>
          <h2>${result.gpa === null ? 'Add your first mark' : result.gpa >= 3.67 ? 'Excellent work' : result.gpa >= 3 ? 'Strong semester' : result.gpa >= 2 ? 'On track — keep going' : 'Time to catch up'}</h2>
          <p class="muted">${result.gpa === null ? 'Enter quiz, midterm and lab results to see your course averages and GPA.' : `Weighted by ${U.plural(result.credits, 'credit')} across ${U.plural(graded.length, 'graded course')}.`}</p>
          <div class="gpa-stats">
            <div><b>${avg === null ? '—' : `${fmt(avg)}%`}</b><span>average score</span></div>
            <div><b>${best ? esc(best.course.name) : '—'}</b><span>${best ? `best course · ${best.summary.grade.letter}` : 'best course'}</span></div>
            <div><b>${DB.count('grades')}</b><span>marks entered</span></div>
          </div>
        </div>
      </section>`;
  }

  function targetBlock(c, s, targets) {
    if (!s.count) return '';
    const min = targets[c.id] ?? 90;
    const n = G.needed(s, min);
    const msg = {
      secured: `<b class="t-good">Secured</b> — you already have enough points.`,
      possible: `You need <b>${fmt(n.score)}%</b> on the remaining ${fmt(s.remaining)}%.`,
      impossible: `<b class="t-bad">Out of reach</b> — the best possible result is ${fmt(s.maxPossible)}%.`,
      closed: `All marks are in: final result <b>${fmt(s.earned)}%</b>.`
    }[n.status];
    const pct = n.status === 'possible' ? n.score : n.status === 'secured' ? 0 : 100;
    return `
      <div class="gtarget gtarget-${n.status}">
        <label>Aim for
          <select data-target="${c.id}" aria-label="Target grade for ${esc(c.name)}">
            ${TARGET_OPTIONS.map(([m, l]) => `<option value="${m}" ${m === min ? 'selected' : ''}>${l} · ${m}%+</option>`).join('')}
          </select>
        </label>
        <p>${msg}</p>
        ${n.status === 'possible' ? `<span class="gneed" title="Difficulty"><i style="width:${pct}%"></i></span>` : ''}
      </div>`;
  }

  function courseCard(p, marks, targets) {
    const { course: c, summary: s } = p;
    const lost = Math.max(0, s.weight - s.earned);
    return `
      <article class="card gcard" style="--course:${esc(c.color)}">
        <header class="gcard-head">
          <span class="gcard-dot"></span>
          <div><h3>${esc(c.name)}</h3><p class="muted tiny">${U.plural(c.credits || 0, 'credit')}${c.code ? ` · ${esc(c.code)}` : ''}</p></div>
          ${s.grade ? `<span class="gletter gletter-lg g-${tone(s.grade.letter)}">${s.grade.letter}</span>` : ''}
        </header>
        <div class="gcard-score">
          <b>${s.current === null ? '—' : `${fmt(s.current)}%`}</b>
          <span class="muted">${s.current === null ? 'no marks yet' : `average · ${s.grade.points.toFixed(2)} points`}</span>
        </div>
        <div class="gbar" role="img" aria-label="${fmt(s.earned)} points earned, ${fmt(lost)} lost, ${fmt(s.remaining)} still open">
          <i class="gbar-earned" style="width:${s.earned}%"></i><i class="gbar-lost" style="width:${lost}%"></i>
        </div>
        <p class="gbar-legend tiny"><span class="k-earned">${fmt(s.earned)} earned</span><span class="k-lost">${fmt(lost)} lost</span><span class="k-open">${fmt(s.remaining)} open</span></p>
        ${marks.length ? `<ul class="glist">${marks.map((m) => `
          <li><button type="button" data-mark="${m.id}">
            <span class="glist-title">${esc(m.title)}</span>
            <span class="muted tiny">${fmt(m.weight)}%</span>
            <span class="gscore g-${tone(G.letter(m.score).letter)}">${fmt(m.score)}</span>
          </button></li>`).join('')}</ul>` : ''}
        ${targetBlock(c, s, targets)}
        <button type="button" class="btn btn-ghost btn-sm gcard-add" data-add="${c.id}">${UI.icon('plus')}Add mark</button>
      </article>`;
  }

  let root = null;
  const page = {
    title: 'Grades',
    subtitle() {
      const r = G.gpa(DB.all('courses'), DB.all('grades'));
      return r.gpa === null ? 'Track marks and see your GPA' : `GPA ${r.gpa.toFixed(2)} · ${U.plural(DB.count('grades'), 'mark')}`;
    },
    actions: () => `<button class="btn btn-primary" id="add-mark">${UI.icon('plus')}<span>New mark</span></button>`,

    mount(view) {
      root = view;
      document.getElementById('add-mark').addEventListener('click', () => {
        if (!DB.count('courses')) { location.hash = '#/courses'; UI.toast('Add a course first, then its marks'); return; }
        openMarkEditor(null);
      });
      view.addEventListener('click', (e) => {
        const add = e.target.closest('[data-add]');
        if (add) return openMarkEditor(null, add.dataset.add);
        const m = e.target.closest('[data-mark]');
        if (m) openMarkEditor(DB.get('grades', m.dataset.mark));
      });
      view.addEventListener('change', (e) => {
        const id = e.target.dataset.target;
        if (!id) return;
        saveTarget(id, Number(e.target.value));
        page.update();
      });
      page.update();
    },

    update() {
      document.getElementById('page-subtitle').textContent = page.subtitle();
      const courses = DB.all('courses');
      if (!courses.length) {
        root.innerHTML = UI.empty('No courses yet', 'Grades belong to courses. Add your courses first, then enter marks for each one.',
          '<a class="btn btn-primary" href="#/courses">Go to Courses</a>');
        return;
      }
      const grades = DB.all('grades');
      const result = G.gpa(courses, grades);
      const targets = loadTargets();
      root.innerHTML = `
        ${hero(result)}
        <div class="grade-grid">${result.perCourse.map((p) => courseCard(p, grades.filter((g) => g.courseId === p.course.id), targets)).join('')}</div>
        <details class="card gscale"><summary>Grading scale (credit system of Kazakhstan)</summary>
          <div class="gscale-row">${G.SCALE.map(([min, l, pts], i) => `<span class="g-${tone(l)}"><b>${l}</b>${min}${i ? `–${G.SCALE[i - 1][0] - 1}` : '–100'}%<em>${pts.toFixed(2)}</em></span>`).join('')}</div>
        </details>`;
    }
  };

  UT.pages = UT.pages || {};
  UT.pages.grades = page;
})(globalThis.UT = globalThis.UT || {});
