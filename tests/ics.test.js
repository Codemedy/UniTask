/* Unit tests for the iCalendar export (assets/js/ics.js). Run with:  npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./load-app');

const { UT } = loadApp(['ics.js']);
const now = new Date('2026-12-11T10:00:00'); // a Friday
const courses = [{ id: 'crs_1', name: 'Database Systems', teacher: 'Prof. M. Ospanova' }];
const unfold = (s) => s.replace(/\r\n /g, '');

test('tasks become events: timed with 30 minutes, all-day without a time, done tasks skipped', () => {
  const ics = unfold(UT.ICS.build({
    courses,
    classes: [],
    tasks: [
      { id: 'tsk_a', title: 'SQL quiz; JOINs, GROUP BY', courseId: 'crs_1', priority: 'high', status: 'todo', dueDate: '2026-12-14', dueTime: '09:00', description: 'line 1\nline 2' },
      { id: 'tsk_b', title: 'Essay', priority: 'low', status: 'in_progress', dueDate: '2026-12-31', dueTime: null },
      { id: 'tsk_c', title: 'Old', priority: 'low', status: 'done', dueDate: '2026-12-01' },
      { id: 'tsk_d', title: 'No date', priority: 'low', status: 'todo', dueDate: null }
    ]
  }, now));
  assert.match(ics, /^BEGIN:VCALENDAR\r\nVERSION:2.0\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(ics, /UID:tsk_a@unitask\r\nDTSTAMP:\d{8}T\d{6}Z\r\nDTSTART:20261214T090000\r\nDURATION:PT30M\r\n/);
  assert.match(ics, /SUMMARY:Due: SQL quiz\\; JOINs\\, GROUP BY\r\n/);
  assert.match(ics, /DESCRIPTION:Course: Database Systems\\nPriority: high\\nline 1\\nline 2\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n/); // year boundary
  assert.match(ics, /TRIGGER:-P1D/);
});

test('weekly classes repeat on their weekday, starting this week', () => {
  const ics = unfold(UT.ICS.build({
    courses, tasks: [],
    classes: [{ id: 'cls_1', courseId: 'crs_1', day: 2, startTime: '14:00', endTime: '15:30', kind: 'lab', location: 'Lab 2' }]
  }, now));
  assert.match(ics, /DTSTART:20261208T140000\r\nDTEND:20261208T153000\r\nRRULE:FREQ=WEEKLY;BYDAY=TU\r\nSUMMARY:Database Systems \(Lab\)\r\nLOCATION:Lab 2\r\n/);
});

test('long lines are folded to at most 75 characters', () => {
  const ics = UT.ICS.build({ courses: [], classes: [], tasks: [{ id: 'tsk_l', title: 'x'.repeat(200), priority: 'low', status: 'todo', dueDate: '2026-12-20' }] }, now);
  ics.split('\r\n').forEach((line) => assert.ok(line.length <= 75, line));
  assert.match(unfold(ics), new RegExp(`SUMMARY:Due: ${'x'.repeat(200)}\r\n`));
});

test('folding counts UTF-8 octets and never splits a character', () => {
  const title = `${'Ж'.repeat(40)}😀${'я'.repeat(40)}`;
  const ics = UT.ICS.build({ courses: [], classes: [], tasks: [{ id: 'tsk_u', title, priority: 'low', status: 'todo', dueDate: '2026-12-20' }] }, now);
  ics.split('\r\n').forEach((line) => assert.ok(new TextEncoder().encode(line).length <= 75, line));
  assert.ok(!/�/.test(ics));
  assert.ok(unfold(ics).includes(`SUMMARY:Due: ${title}\r\n`));
});
