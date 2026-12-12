/* UniTask — scripts/build-erd.js
 * Builds the database Entity-Relationship document from the live schema
 * (assets/js/schema.js) and the demo SQLite database:
 *   docs/erd/UniTask-ERD.html   (always)
 *   docs/UniTask-ERD.pdf        (when Playwright + Chromium are installed)
 * Usage: npm run docs:erd
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

require('../assets/js/schema.js');
const S = globalThis.UT.SCHEMA;
const ROOT = path.join(__dirname, '..');
const OUT_HTML = path.join(ROOT, 'docs', 'erd', 'UniTask-ERD.html');
const OUT_PDF = path.join(ROOT, 'docs', 'UniTask-ERD.pdf');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const snake = (name) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const ENTITY = { studyBlocks: 'study_blocks', focusSessions: 'focus_sessions' };
const sqlName = (t) => ENTITY[t] || t;

/* ---------- what each table and column means ---------- */
const TABLE_INFO = {
  courses: 'The subjects a student takes this semester. The central parent table: classes, grades, tasks, notes and focus sessions all point to it.',
  tasks: 'Assignments, exams, projects and readings with a deadline, priority and status. Shown on Dashboard, Tasks, Board and Calendar.',
  subtasks: 'Checklist items inside one task. They only exist together with their task.',
  classes: 'Recurring weekly timetable slots (lectures, practices, labs, seminars) of a course.',
  notes: 'Study notes in Markdown-like text, optionally linked to a course and/or a task, with tags and pinning.',
  grades: 'Marks received in a course. score × weight builds the current course grade and GPA.',
  studyBlocks: 'Time blocks the student plans on a concrete date to work on a task (Planner page, calendar, .ics export).',
  focusSessions: 'Finished Pomodoro / focus-timer sessions. Feed the study-time statistics, streaks and heatmap.',
  activity: 'Audit log written automatically by the data layer ("Recent activity" feed). Keeps the last 200 rows.'
};
const COL_INFO = {
  id: 'Primary key: prefix + time + random part',
  createdAt: 'When the row was created (ISO 8601)', updatedAt: 'When the row was last changed (ISO 8601)',
  'courses.name': 'Course name, e.g. "Database Systems"', 'courses.code': 'Course code, e.g. "CSE 204"',
  'courses.teacher': 'Teacher name', 'courses.color': 'Colour used for the course everywhere in the UI',
  'courses.credits': 'ECTS credits, used for GPA weighting',
  'tasks.courseId': 'Course the task belongs to (optional)', 'tasks.title': 'Short task title',
  'tasks.description': 'Details', 'tasks.type': 'Kind of work', 'tasks.priority': 'Importance',
  'tasks.status': 'Workflow column (Board page)', 'tasks.dueDate': 'Deadline date', 'tasks.dueTime': 'Deadline time',
  'tasks.estimatedHours': 'Planned effort in hours', 'tasks.completedAt': 'Set automatically when status becomes done, cleared on reopen',
  'subtasks.taskId': 'Parent task', 'subtasks.title': 'Checklist item text', 'subtasks.done': 'Ticked or not',
  'subtasks.position': 'Order inside the checklist',
  'classes.courseId': 'Course of this class', 'classes.day': '1 = Monday … 7 = Sunday', 'classes.startTime': 'Start time',
  'classes.endTime': 'End time; CHECK end_time > start_time', 'classes.kind': 'Type of class', 'classes.location': 'Room or building',
  'notes.courseId': 'Linked course (optional)', 'notes.taskId': 'Linked task (optional)', 'notes.title': 'Note title',
  'notes.content': 'Note text', 'notes.tags': 'Lower-case unique tags (JSON array)', 'notes.pinned': 'Pinned to the top / Dashboard',
  'grades.courseId': 'Course the mark belongs to', 'grades.title': 'What was graded, e.g. "Midterm"', 'grades.score': 'Result in percent',
  'grades.weight': 'Share of the final course grade, %',
  'studyBlocks.title': 'What the student plans to do', 'studyBlocks.taskId': 'Task the block is for (optional)',
  'studyBlocks.date': 'Calendar date', 'studyBlocks.startTime': 'Start time', 'studyBlocks.endTime': 'End time; CHECK end_time > start_time',
  'focusSessions.taskId': 'Task worked on (optional)', 'focusSessions.courseId': 'Course the minutes count for (optional)',
  'focusSessions.minutes': 'Length of the session', 'focusSessions.startedAt': 'Start of the session',
  'focusSessions.title': 'Free-text label of the session', 'focusSessions.endedAt': 'End of the session',
  'activity.entity': 'Which table the event is about', 'activity.entityId': 'Id of that row (polymorphic, no FK)',
  'activity.action': 'What happened', 'activity.label': 'Readable title at the moment of the event'
};
const SQL_TYPE = {
  id: 'TEXT', string: 'TEXT', int: 'INTEGER', number: 'REAL', bool: 'INTEGER', enum: 'TEXT', date: 'TEXT',
  time: 'TEXT', color: 'TEXT', datetime: 'TEXT', tags: 'TEXT', ref: 'TEXT'
};
const LOGICAL = {
  id: 'id', string: 'string', int: 'integer', number: 'decimal', bool: 'boolean', enum: 'enum', date: 'date',
  time: 'time', color: 'colour', datetime: 'timestamp', tags: 'string[]', ref: 'reference'
};

function constraints(table, name, f) {
  const c = [];
  if (f.type === 'id') c.push('<b>PK</b>');
  if (f.type === 'ref') c.push(`<b>FK</b> → ${sqlName(f.ref)}.id, ON DELETE ${f.onDelete}`);
  if (f.required || f.type === 'id' || name === 'createdAt' || name === 'updatedAt') c.push('NOT NULL');
  if (f.type === 'string' && f.max) c.push(f.required ? `length 1–${f.max}` : `length ≤ ${f.max}`);
  if ((f.type === 'int' || f.type === 'number') && (f.min !== undefined || f.max !== undefined)) {
    c.push(f.max !== undefined ? `${f.min ?? '−∞'} … ${f.max}` : `≥ ${f.min}`);
  }
  if (f.type === 'enum') c.push(`IN (${f.values.join(', ')})`);
  if (f.type === 'date') c.push('YYYY-MM-DD');
  if (f.type === 'time') c.push('HH:MM');
  if (f.type === 'color') c.push('#rrggbb');
  if (f.type === 'bool') c.push('0 / 1');
  if (f.type === 'tags') c.push('JSON array');
  if (f.default !== undefined && !(Array.isArray(f.default) && !f.default.length)) c.push(`default ${JSON.stringify(f.default)}`);
  return c.join(' · ');
}

/* ---------- ER diagram (crow's-foot notation, hand-placed) ---------- */
const W = 214, HEAD = 28, ROW = 18;
const BOX = {
  classes:       { x: 0,   y: 0 },
  courses:       { x: 0,   y: 266 },
  grades:        { x: 0,   y: 512 },
  notes:         { x: 272, y: 0 },
  focusSessions: { x: 272, y: 496 },
  activity:      { x: 544, y: 0, dashed: true },
  tasks:         { x: 544, y: 220 },
  subtasks:      { x: 816, y: 0 },
  studyBlocks:   { x: 816, y: 512 }
};
const shownFields = (t) => Object.keys(S.tables[t].fields).filter((k) => k !== 'createdAt' && k !== 'updatedAt');
const boxH = (t) => HEAD + shownFields(t).length * ROW + 6;

function entityBox(t) {
  const { x, y, dashed } = BOX[t];
  const h = boxH(t);
  const fields = S.tables[t].fields;
  let s = `<g class="ent${dashed ? ' sys' : ''}">`;
  s += `<rect x="${x}" y="${y}" width="${W}" height="${h}" rx="7" class="box"/>`;
  s += `<path d="M${x} ${y + 7} a7 7 0 0 1 7 -7 h${W - 14} a7 7 0 0 1 7 7 v${HEAD - 7} h-${W} z" class="head"/>`;
  s += `<text x="${x + 12}" y="${y + 19}" class="title">${sqlName(t).toUpperCase()}</text>`;
  shownFields(t).forEach((k, i) => {
    const f = fields[k];
    const ry = y + HEAD + 4 + i * ROW;
    const key = f.type === 'id' ? 'PK' : f.type === 'ref' ? 'FK' : '';
    if (key) s += `<text x="${x + 10}" y="${ry + 12.5}" class="key ${key.toLowerCase()}">${key}</text>`;
    s += `<text x="${x + 34}" y="${ry + 12.5}" class="col${f.required || f.type === 'id' ? ' req' : ''}">${snake(k)}</text>`;
    s += `<text x="${x + W - 10}" y="${ry + 12.5}" class="type" text-anchor="end">${LOGICAL[f.type]}</text>`;
  });
  return s + '</g>';
}

/* marker at point p, d = unit direction pointing INTO the box */
function mark(p, d, kind) {
  const n = { x: -d.y, y: d.x };
  const at = (k) => ({ x: p.x - d.x * k, y: p.y - d.y * k });
  const bar = (k) => { const q = at(k); return `<line x1="${q.x + n.x * 7}" y1="${q.y + n.y * 7}" x2="${q.x - n.x * 7}" y2="${q.y - n.y * 7}"/>`; };
  const ring = (k) => { const q = at(k); return `<circle cx="${q.x}" cy="${q.y}" r="4.2" class="ring"/>`; };
  if (kind === 'one') return bar(9) + bar(15);
  if (kind === 'zeroOne') return bar(9) + ring(19);
  // zero-or-many: crow's foot + ring
  const tip = at(13);
  return `<line x1="${tip.x}" y1="${tip.y}" x2="${p.x + n.x * 8}" y2="${p.y + n.y * 8}"/>` +
         `<line x1="${tip.x}" y1="${tip.y}" x2="${p.x}" y2="${p.y}"/>` +
         `<line x1="${tip.x}" y1="${tip.y}" x2="${p.x - n.x * 8}" y2="${p.y - n.y * 8}"/>` + ring(21);
}
function dir(a, b) { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy); return { x: dx / l, y: dy / l }; }

/* each relationship: polyline points from PARENT edge to CHILD edge */
const R = [
  { p: 'courses', c: 'classes',       rule: 'CASCADE',  pts: [[107, 266], [107, boxH('classes')]], lab: [107, 208] },
  { p: 'courses', c: 'grades',        rule: 'CASCADE',  pts: [[107, 266 + boxH('courses')], [107, 512]], lab: [107, 470] },
  { p: 'courses', c: 'tasks',         rule: 'SET NULL', pts: [[214, 336], [544, 336]], lab: [379, 336] },
  { p: 'courses', c: 'notes',         rule: 'SET NULL', pts: [[214, 290], [243, 290], [243, 110], [272, 110]], lab: [243, 200] },
  { p: 'courses', c: 'focusSessions', rule: 'SET NULL', pts: [[214, 380], [243, 380], [243, 580], [272, 580]], lab: [243, 470] },
  { p: 'tasks',   c: 'notes',         rule: 'SET NULL', pts: [[544, 250], [515, 250], [515, 130], [486, 130]], lab: [515, 190] },
  { p: 'tasks',   c: 'focusSessions', rule: 'SET NULL', pts: [[544, 420], [515, 420], [515, 560], [486, 560]], lab: [515, 490] },
  { p: 'tasks',   c: 'subtasks',      rule: 'CASCADE',  pts: [[758, 250], [787, 250], [787, 70], [816, 70]], lab: [787, 160] },
  { p: 'tasks',   c: 'studyBlocks',   rule: 'SET NULL', pts: [[758, 420], [787, 420], [787, 580], [816, 580]], lab: [787, 500] }
];

function relationship(r) {
  const pts = r.pts.map(([x, y]) => ({ x, y }));
  const cls = r.rule === 'CASCADE' ? 'rel cascade' : 'rel setnull';
  const parentKind = S.tables[r.c].fields[Object.keys(S.tables[r.c].fields).find((k) => S.tables[r.c].fields[k].ref === r.p)].required ? 'one' : 'zeroOne';
  let s = `<g class="${cls}"><polyline points="${pts.map((q) => `${q.x},${q.y}`).join(' ')}" fill="none"/>`;
  s += mark(pts[0], dir(pts[1], pts[0]), parentKind);
  s += mark(pts[pts.length - 1], dir(pts[pts.length - 2], pts[pts.length - 1]), 'many');
  const [lx, ly] = r.lab;
  const lw = r.rule === 'CASCADE' ? 54 : 56;
  s += `<rect x="${lx - lw / 2}" y="${ly - 8}" width="${lw}" height="16" rx="8" class="pill"/><text x="${lx}" y="${ly + 3.6}" text-anchor="middle" class="pilltext">${r.rule}</text>`;
  return s + '</g>';
}

function erdSvg() {
  const body = R.map(relationship).join('') + Object.keys(BOX).map(entityBox).join('') +
    `<text x="${544 + W / 2}" y="${boxH('activity') + 16}" text-anchor="middle" class="note">polymorphic: entity + entity_id → any table, no FK</text>`;
  return `<svg viewBox="-6 -6 1042 674" xmlns="http://www.w3.org/2000/svg" class="erd main">${body}</svg>`;
}

/* ---------- server-level diagram ---------- */
function serverSvg() {
  const box = (x, y, w, title, rows, cls = '') => {
    let s = `<g class="ent ${cls}"><rect x="${x}" y="${y}" width="${w}" height="${HEAD + rows.length * ROW + 6}" rx="7" class="box"/>` +
      `<path d="M${x} ${y + 7} a7 7 0 0 1 7 -7 h${w - 14} a7 7 0 0 1 7 7 v${HEAD - 7} h-${w} z" class="head"/>` +
      `<text x="${x + 12}" y="${y + 19}" class="title">${title}</text>`;
    rows.forEach(([key, name, type], i) => {
      const ry = y + HEAD + 4 + i * ROW;
      if (key) s += `<text x="${x + 10}" y="${ry + 12.5}" class="key ${key.split(',')[0].toLowerCase()}">${key}</text>`;
      s += `<text x="${x + (key.length > 2 ? 52 : 34)}" y="${ry + 12.5}" class="col req">${name}</text>`;
      s += `<text x="${x + w - 10}" y="${ry + 12.5}" class="type" text-anchor="end">${type}</text>`;
    });
    return s + '</g>';
  };
  const domain = ['courses', 'tasks', 'subtasks', 'classes', 'notes', 'grades', 'study_blocks', 'focus_sessions', 'activity'];
  let s = box(250, 0, 230, 'USERS', [['PK', 'id', 'text'], ['UK', 'email', 'text, NOCASE'], ['', 'password_hash', 'scrypt'], ['', 'created_at', 'timestamp']]);
  s += box(0, 10, 200, 'SESSIONS', [['PK', 'token_hash', 'sha256'], ['FK', 'user_id', 'reference'], ['', 'expires_at', 'unix ms']]);
  s += box(530, 10, 200, 'SETTINGS', [['PK,FK', 'user_id', 'reference'], ['', 'data', 'JSON object']]);
  s += box(195, 190, 340, 'EVERY DOMAIN TABLE  (×9)', [['PK,FK', 'user_id', 'reference'], ['PK', 'id', 'text'], ['', '… columns from the dictionary', '']], 'stack');
  s += `<text x="365" y="300" text-anchor="middle" class="note">${domain.join(' · ')}</text>`;
  const rel = (pts, a, b) => {
    const p = pts.map(([x, y]) => ({ x, y }));
    return `<g class="rel cascade"><polyline fill="none" points="${pts.map((q) => q.join(',')).join(' ')}"/>` +
      mark(p[0], dir(p[1], p[0]), a) + mark(p[p.length - 1], dir(p[p.length - 2], p[p.length - 1]), b) + '</g>';
  };
  s += rel([[250, 50], [200, 50]], 'one', 'many');
  s += rel([[480, 50], [530, 50]], 'one', 'zeroOne');
  s += rel([[365, 112], [365, 190]], 'one', 'many');
  return `<svg viewBox="-6 -6 742 318" xmlns="http://www.w3.org/2000/svg" class="erd small">${s}</svg>`;
}

/* ---------- demo database figures ---------- */
function demoCounts() {
  const file = path.join(ROOT, 'database', 'unitask-demo.db');
  if (!fs.existsSync(file)) return null;
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file, { readOnly: true });
  const out = {};
  ['users', 'courses', 'tasks', 'subtasks', 'classes', 'notes', 'grades', 'study_blocks', 'focus_sessions', 'activity']
    .forEach((t) => { out[t] = db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n; });
  db.close();
  return out;
}

/* ---------- document ---------- */
function relTable() {
  const rows = [];
  Object.entries(S.tables).forEach(([child, def]) => {
    Object.entries(def.fields).forEach(([k, f]) => {
      if (f.type !== 'ref') return;
      rows.push(`<tr><td><b>${sqlName(f.ref)}</b></td><td><b>${sqlName(child)}</b></td><td><code>${snake(k)}</code></td>
        <td>1 : N</td><td>${f.required ? 'mandatory (1)' : 'optional (0..1)'}</td>
        <td><span class="tag ${f.onDelete === 'CASCADE' ? 'c' : 's'}">${f.onDelete}</span></td>
        <td>${f.onDelete === 'CASCADE' ? `${sqlName(child)} rows of the deleted ${sqlName(f.ref).replace(/s$/, '')} are deleted too` : `${sqlName(child)} rows stay, <code>${snake(k)}</code> becomes NULL`}</td></tr>`);
    });
  });
  return rows.join('');
}

function dictionary() {
  return Object.entries(S.tables).map(([t, def]) => {
    const rows = Object.entries(def.fields).map(([k, f]) => `<tr><td><code class="${f.type === 'id' ? 'pk' : f.type === 'ref' ? 'fk' : ''}">${snake(k)}</code></td>
      <td>${LOGICAL[f.type]}<span class="sql"> ${SQL_TYPE[f.type]}</span></td><td>${constraints(t, k, f)}</td>
      <td>${esc(COL_INFO[`${t}.${k}`] || COL_INFO[k] || '')}</td></tr>`).join('');
    const extra = [];
    if (def.check) extra.push(t === 'classes' || t === 'studyBlocks' ? 'Row CHECK: end_time &gt; start_time' : 'Row CHECK');
    if (def.noActivity) extra.push('not written to the activity log');
    if (def.system) extra.push(`system table, max ${def.maxRows} rows`);
    return `<section class="entity">
      <h3>${sqlName(t)} <span class="meta">id prefix <code>${def.idPrefix}_</code>${extra.length ? ' · ' + extra.join(' · ') : ''}</span></h3>
      <p>${esc(TABLE_INFO[t])}</p>
      <table class="dict"><thead><tr><th>Column</th><th>Type</th><th>Constraints</th><th>Meaning</th></tr></thead><tbody>${rows}</tbody></table>
    </section>`;
  }).join('');
}

function html() {
  const counts = demoCounts();
  const date = new Date().toISOString().slice(0, 10);
  const nTables = Object.keys(S.tables).length;
  const nRel = R.length;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>UniTask — Database ERD</title>
<style>
@page { size: A4; margin: 16mm 15mm 16mm 15mm; }
@page wide { size: A4 landscape; margin: 11mm 12mm; }
:root { --ink:#1b2333; --muted:#5d6779; --line:#d9dee7; --soft:#f4f6fa; --accent:#2a63d6; --cascade:#d4552b; --setnull:#2a78d6; }
* { box-sizing: border-box; }
body { font-family: Inter, system-ui, sans-serif; color: var(--ink); font-size: 10pt; line-height: 1.45; margin: 0; background: #fff; }
code { font-family: 'DejaVu Sans Mono', monospace; font-size: .86em; background: var(--soft); padding: 0 .3em; border-radius: 3px; }
h1 { font-size: 25pt; line-height: 1.1; margin: 0 0 6px; letter-spacing: -.02em; }
h2 { font-size: 15pt; margin: 0 0 8px; letter-spacing: -.01em; }
h3 { font-size: 11.5pt; margin: 0 0 3px; }
p { margin: 0 0 8px; }
.eyebrow { color: var(--accent); font-weight: 600; letter-spacing: .08em; text-transform: uppercase; font-size: 8.5pt; }
.lead { font-size: 11.5pt; color: var(--muted); max-width: 150mm; }
.cover { border-bottom: 2px solid var(--ink); padding-bottom: 12px; margin-bottom: 16px; }
.facts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 14px 0 16px; }
.fact { background: var(--soft); border-radius: 8px; padding: 9px 11px; }
.fact b { display: block; font-size: 17pt; line-height: 1.1; }
.fact span { color: var(--muted); font-size: 8.5pt; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.card { border: 1px solid var(--line); border-radius: 8px; padding: 10px 12px; }
.card h3 { margin-bottom: 6px; }
ul { margin: 0; padding-left: 16px; } li { margin-bottom: 3px; }
table { border-collapse: collapse; width: 100%; font-size: 8.8pt; }
th { text-align: left; font-weight: 600; color: var(--muted); border-bottom: 1.5px solid var(--ink); padding: 4px 6px; font-size: 8pt; text-transform: uppercase; letter-spacing: .04em; }
td { border-bottom: 1px solid var(--line); padding: 4px 6px; vertical-align: top; }
.tag { font-size: 7.5pt; font-weight: 700; padding: 1px 6px; border-radius: 8px; color: #fff; white-space: nowrap; }
.tag.c { background: var(--cascade); } .tag.s { background: var(--setnull); }
.legend { display: flex; gap: 18px; flex-wrap: wrap; font-size: 8.5pt; color: var(--muted); align-items: center; }
.legend svg { vertical-align: middle; }
.page { break-before: page; }
.wide { page: wide; break-before: page; }
.wide h2 { margin-bottom: 2px; }
.erd { width: 100%; height: auto; display: block; }
.erd .box { fill: #fff; stroke: #9aa5b8; stroke-width: 1.2; }
.erd .head { fill: #1f2a44; }
.erd .sys .box { stroke-dasharray: 5 3; } .erd .sys .head { fill: #6b7485; }
.erd .stack .head { fill: #3c4a6b; }
.erd .title { fill: #fff; font: 700 11.5px Inter, sans-serif; letter-spacing: .04em; }
.erd .col { font: 11px 'DejaVu Sans Mono', monospace; fill: #4a5366; } .erd .col.req { fill: #1b2333; font-weight: 700; }
.erd .type { font: italic 10px Inter, sans-serif; fill: #7a8496; }
.erd .key { font: 700 8.5px Inter, sans-serif; } .erd .key.pk { fill: #b7791f; } .erd .key.fk { fill: #2a63d6; } .erd .key.uk { fill: #2f855a; }
.erd .rel polyline, .erd .rel line { stroke-width: 1.6; }
.erd .rel.cascade polyline, .erd .rel.cascade line { stroke: var(--cascade); }
.erd .rel.setnull polyline, .erd .rel.setnull line { stroke: var(--setnull); }
.erd .rel.setnull polyline { stroke-dasharray: 6 4; }
.erd .ring { fill: #fff; stroke-width: 1.6; } .erd .rel.cascade .ring { stroke: var(--cascade); } .erd .rel.setnull .ring { stroke: var(--setnull); }
.erd .pill { fill: #fff; stroke-width: 1.2; } .erd .rel.cascade .pill { stroke: var(--cascade); } .erd .rel.setnull .pill { stroke: var(--setnull); }
.erd .pilltext { font: 700 8.5px Inter, sans-serif; letter-spacing: .03em; } .erd .rel.cascade .pilltext { fill: var(--cascade); } .erd .rel.setnull .pilltext { fill: var(--setnull); }
.erd .note { font: italic 10px Inter, sans-serif; fill: #6b7485; }
.erd.small { max-width: 145mm; margin: 4px auto 8px; }
.erd.main { height: 164mm; width: auto; margin: 0 auto; }
.entity { break-inside: avoid; margin-bottom: 14px; }
.entity p { color: var(--muted); margin-bottom: 5px; }
.entity .meta { font-weight: 400; color: var(--muted); font-size: 8.5pt; margin-left: 6px; }
.dict td:first-child { width: 27%; } .dict td:nth-child(2) { width: 15%; white-space: nowrap; } .dict td:nth-child(3) { width: 31%; }
.dict code.pk { color: #8a5a0b; font-weight: 700; } .dict code.fk { color: #1f4fb4; font-weight: 700; }
.sql { color: var(--muted); font-size: 7.5pt; }
.foot { color: var(--muted); font-size: 8pt; margin-top: 10px; }
</style></head><body>

<header class="cover">
  <div class="eyebrow">UniTask · Student Productivity Platform</div>
  <h1>Database Entity-Relationship Model</h1>
  <p class="lead">Entities, attributes, keys, relationships and integrity rules of the UniTask database: the same schema runs in the browser (LocalStorage) and on the server (SQLite).</p>
  <p class="foot">Team: Ruslan, Arsen, Amirkhan · Mentor: Arslan · Generated ${date} from <code>assets/js/schema.js</code> and <code>server/schema.sql</code></p>
</header>

<div class="facts">
  <div class="fact"><b>${nTables}</b><span>domain entities</span></div>
  <div class="fact"><b>${nRel}</b><span>foreign-key relationships</span></div>
  <div class="fact"><b>+3</b><span>server tables: users, sessions, settings</span></div>
  <div class="fact"><b>1 schema</b><span>shared by browser and server code</span></div>
</div>

<div class="two">
  <div class="card"><h3>Two storage levels, one model</h3>
    <ul>
      <li><b>Guest mode:</b> data lives in the browser. A relational layer (<code>assets/js/db.js</code>) on top of LocalStorage enforces primary keys, foreign keys, CHECK rules and cascades.</li>
      <li><b>Account mode:</b> after sign-up every change is synced to <b>SQLite</b> on the Node.js server (<code>data/unitask.db</code>). Each row also gets a <code>user_id</code>.</li>
      <li>Both levels read column names, types and rules from <code>schema.js</code>, so they cannot drift apart.</li>
    </ul>
  </div>
  <div class="card"><h3>How to read the diagram</h3>
    <div class="legend" style="flex-direction:column;align-items:flex-start;gap:6px">
      ${legendRow('one', 'many', 'cascade', 'exactly one parent → zero or many children; deleting the parent deletes the children (CASCADE)')}
      ${legendRow('zeroOne', 'many', 'setnull', 'optional parent → zero or many children; deleting the parent sets the FK to NULL')}
      <span><b style="color:#b7791f">PK</b> primary key · <b style="color:#2a63d6">FK</b> foreign key · <b>bold</b> column = NOT NULL</span>
      <span>Dashed entity = system table without foreign keys</span>
    </div>
  </div>
</div>

<h2 style="margin-top:16px">Entities at a glance</h2>
<table><thead><tr><th>Entity</th><th>Purpose</th><th>Parents</th></tr></thead><tbody>
${Object.entries(S.tables).map(([t, def]) => {
  const parents = Object.entries(def.fields).filter(([, f]) => f.type === 'ref').map(([, f]) => sqlName(f.ref));
  return `<tr><td><b>${sqlName(t)}</b></td><td>${esc(TABLE_INFO[t])}</td><td>${parents.join(', ') || '—'}</td></tr>`;
}).join('')}
</tbody></table>

<section class="wide">
  <h2>ER diagram</h2>
  <p class="foot" style="margin:0 0 6px">Crow's-foot notation. Every table also has <code>created_at</code> and <code>updated_at</code> (activity: <code>created_at</code> only); they are omitted here and listed in the data dictionary.</p>
  ${erdSvg()}
  <div class="legend" style="margin-top:6px">
    ${legendRow('one', 'many', 'cascade', 'mandatory parent · ON DELETE CASCADE')}
    ${legendRow('zeroOne', 'many', 'setnull', 'optional parent · ON DELETE SET NULL')}
    <span><b style="color:#b7791f">PK</b> primary key · <b style="color:#2a63d6">FK</b> foreign key · <b>bold</b> = NOT NULL</span>
  </div>
</section>

<section class="page">
  <h2>Relationships</h2>
  <p>All relationships are one-to-many. There is no many-to-many table: tags are stored as a JSON array inside <code>notes</code> (a <code>tags</code> / <code>note_tags</code> pair is prepared in <code>docs/schema.sql</code> for a future version).</p>
  <table><thead><tr><th>Parent</th><th>Child</th><th>FK column</th><th>Card.</th><th>Parent is</th><th>On delete</th><th>Effect</th></tr></thead>
  <tbody>${relTable()}</tbody></table>

  <h2 style="margin-top:18px">What happens when you delete</h2>
  <div class="two">
    <div class="card"><h3>Delete a course</h3><ul>
      <li><b>classes</b> and <b>grades</b> of the course are deleted (CASCADE).</li>
      <li><b>tasks</b>, <b>notes</b> and <b>focus_sessions</b> stay, their <code>course_id</code> becomes NULL.</li>
      <li>Tasks are only unlinked, so their subtasks stay too.</li></ul></div>
    <div class="card"><h3>Delete a task</h3><ul>
      <li>Its <b>subtasks</b> are deleted (CASCADE).</li>
      <li><b>notes</b>, <b>focus_sessions</b> and <b>study_blocks</b> stay, their <code>task_id</code> becomes NULL.</li>
      <li>Before deleting, the app calls <code>DB.previewDelete()</code> and shows the user exactly this list.</li></ul></div>
  </div>

  <h2 style="margin-top:18px">Integrity rules</h2>
  <table><thead><tr><th>Rule</th><th>Browser (db.js)</th><th>Server (SQLite)</th></tr></thead><tbody>
    <tr><td>Primary key</td><td>generated <code>prefix_time+random</code>, duplicates rejected</td><td><code>PRIMARY KEY (user_id, id)</code></td></tr>
    <tr><td>Foreign key</td><td>type <code>ref</code>: parent must exist</td><td>composite <code>FOREIGN KEY (user_id, x_id)</code>, <code>PRAGMA foreign_keys = ON</code></td></tr>
    <tr><td>NOT NULL, length, range, enum</td><td>validated from <code>schema.js</code> before every write</td><td><code>STRICT</code> tables + <code>CHECK</code> constraints</td></tr>
    <tr><td>Row rule</td><td><code>check()</code>: end time after start time</td><td><code>CHECK (end_time &gt; start_time)</code></td></tr>
    <tr><td>ON DELETE SET NULL</td><td>recursive delete plan in <code>DB.remove()</code></td><td><code>BEFORE DELETE</code> triggers (plain SET NULL would also clear <code>user_id</code>)</td></tr>
    <tr><td>Business rule</td><td>classes / study blocks of one day must not overlap</td><td>—</td></tr>
    <tr><td>Atomic writes</td><td>backup import is all-or-nothing</td><td>each sync batch runs in one transaction</td></tr>
  </tbody></table>
</section>

<section style="margin-top:18px">
  <h2>Data dictionary</h2>
  <p>Logical type and the SQLite storage type (grey). Column names are shown in <code>snake_case</code> as in SQL; the JavaScript code uses the same names in camelCase (<code>course_id</code> ↔ <code>courseId</code>).</p>
  ${dictionary()}
</section>

<section class="page">
  <h2>Server database (SQLite)</h2>
  <p>The Node.js server (<code>npm start</code>) stores accounts and their data in <code>data/unitask.db</code> using the built-in <code>node:sqlite</code> module. On top of the nine domain tables it adds three tables, and every domain row belongs to a user.</p>
  ${serverSvg()}
  <table><thead><tr><th>Table</th><th>Columns</th><th>Purpose</th></tr></thead><tbody>
    <tr><td><b>users</b></td><td><code>id</code> PK, <code>email</code> UNIQUE NOCASE, <code>password_hash</code>, <code>created_at</code></td><td>Accounts. Passwords are stored only as a salted <b>scrypt</b> hash.</td></tr>
    <tr><td><b>sessions</b></td><td><code>token_hash</code> PK, <code>user_id</code> FK, <code>expires_at</code></td><td>Sign-in sessions (30 days). Only the SHA-256 of the token is stored, so a stolen database does not reveal live tokens.</td></tr>
    <tr><td><b>settings</b></td><td><code>user_id</code> PK/FK, <code>data</code> JSON</td><td>One row per user: theme, name, week start, working hours, notifications.</td></tr>
  </tbody></table>
  <div class="two" style="margin-top:12px">
    <div class="card"><h3>Isolation between users</h3><ul>
      <li>Every key is composite: <code>(user_id, id)</code>.</li>
      <li>Foreign keys include <code>user_id</code>, so a task can never point to another student's course.</li>
      <li>Deleting a user removes all of their rows (<code>ON DELETE CASCADE</code> from <code>users</code>).</li></ul></div>
    <div class="card"><h3>Sync protocol</h3><ul>
      <li>The browser queues each write and sends it to <code>POST /api/sync</code>; offline changes are sent later.</li>
      <li>The server applies a batch in <b>one transaction</b>: one broken constraint rolls back the whole batch (HTTP 400).</li>
      <li><code>GET /api/data</code> returns all tables of the signed-in user.</li></ul></div>
  </div>
  ${counts ? `<h2 style="margin-top:16px">Demo database</h2>
  <p><code>database/unitask-demo.db</code> is created by <code>npm run db:demo</code> (<code>npm run db:seed</code> fills <code>data/unitask.db</code> for the running server). Demo account: <b>demo@unitask.app</b> / <b>demo1234</b>. It can be opened in DB Browser for SQLite or DBeaver.</p>
  <p>With Docker no extra step is needed: <code>docker compose up</code> builds the image, starts the server, creates <code>/app/data/unitask.db</code> in the <code>unitask-data</code> volume and seeds the demo account on the first start.</p>
  <table><thead><tr>${Object.keys(counts).map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody><tr>${Object.values(counts).map((n) => `<td><b>${n}</b></td>`).join('')}</tr></tbody></table>` : ''}
  <p class="foot">Sources: <code>assets/js/schema.js</code> (model), <code>assets/js/db.js</code> (browser engine), <code>server/schema.sql</code> + <code>server/store.js</code> (SQLite), <code>docs/schema.sql</code> (PostgreSQL version). Regenerate this document with <code>npm run docs:erd</code>.</p>
</section>
</body></html>`;
}

function legendRow(a, b, cls, text) {
  const p0 = { x: 4, y: 9 }, p1 = { x: 74, y: 9 };
  const svg = `<svg width="80" height="18" class="erd" style="width:80px;display:inline"><g class="rel ${cls}"><polyline fill="none" points="4,9 74,9"/>${mark(p0, { x: -1, y: 0 }, a)}${mark(p1, { x: 1, y: 0 }, b)}</g></svg>`;
  return `<span>${svg} ${text}</span>`;
}

async function main() {
  fs.mkdirSync(path.dirname(OUT_HTML), { recursive: true });
  fs.writeFileSync(OUT_HTML, html());
  console.log(`Wrote ${path.relative(ROOT, OUT_HTML)}`);
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) {
    console.log('Playwright is not installed: open the HTML file in a browser and print it to PDF.');
    return;
  }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + OUT_HTML);
  await page.pdf({ path: OUT_PDF, preferCSSPageSize: true, printBackground: true,
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="width:100%;font:8px Inter,sans-serif;color:#8a93a3;padding:0 15mm;display:flex;justify-content:space-between"><span>UniTask · Database ERD</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>' });
  await browser.close();
  console.log(`Wrote ${path.relative(ROOT, OUT_PDF)}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
