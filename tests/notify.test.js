/* Unit tests for deadline reminders (assets/js/notify.js). Run with:  npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, plain } = require('./load-app');

const { UT } = loadApp(['notify.js']);
const { dueReminders } = UT.Notify;
const at = (s) => new Date(s).getTime();
const task = (id, dueDate, dueTime, status = 'todo') => ({ id, title: id, dueDate, dueTime, status });
const kinds = (list) => plain(list.map((r) => `${r.task.id}:${r.kind}`));

test('reminds 1 day before, 1 hour before and when overdue, using the most urgent stage', () => {
  const tasks = [
    task('in20h', '2026-12-12', '10:00'),
    task('in30min', '2026-12-11', '14:30'),
    task('late', '2026-12-10', '09:00'),
    task('nextWeek', '2026-12-18', '10:00'),
    task('noTime', '2026-12-11', null),        // end of day 23:59
    task('done', '2026-12-10', '09:00', 'done'),
    { id: 'noDate', title: 'x', dueDate: null, status: 'todo' }
  ];
  assert.deepEqual(kinds(dueReminders(tasks, at('2026-12-11T14:00:00'), [])), ['in20h:day', 'in30min:hour', 'late:overdue', 'noTime:day']);
});

test('each reminder fires once; a moved deadline reminds again', () => {
  const t = task('lab', '2026-12-12', '10:00');
  const now = at('2026-12-11T12:00:00');
  const first = dueReminders([t], now, []);
  assert.equal(first.length, 1);
  assert.equal(dueReminders([t], now + 60000, [first[0].key]).length, 0);
  // an hour before: a new stage
  assert.deepEqual(kinds(dueReminders([t], at('2026-12-12T09:30:00'), [first[0].key])), ['lab:hour']);
  // deadline postponed: reminders start over
  assert.equal(dueReminders([task('lab', '2026-12-12', '11:00')], now, [first[0].key]).length, 1);
});
