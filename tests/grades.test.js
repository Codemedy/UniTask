/* Unit tests for grade maths (assets/js/grades.js) and the grades table. Run with:  npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, plain } = require('./load-app');

const { UT } = loadApp(['grades.js']);
const G = UT.Grades;

test('percent maps to the Kazakhstan letter scale at the boundaries', () => {
  assert.deepEqual([100, 95, 94.9, 90, 85, 80, 75, 70, 65, 60, 55, 50, 49.9, 0].map((p) => G.letter(p).letter),
    ['A', 'A', 'A-', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F', 'F']);
  assert.equal(G.letter(86).points, 3.33);
});

test('course summary is the weighted average of the marks entered so far', () => {
  const s = G.courseSummary([{ score: 90, weight: 30 }, { score: 70, weight: 30 }]);
  assert.deepEqual(plain(s), {
    count: 2, weight: 60, remaining: 40, earned: 48, current: 80, maxPossible: 88,
    grade: { min: 80, letter: 'B', points: 3 }
  });
  assert.equal(G.courseSummary([]).current, null);
});

test('needed score on the final: possible, secured, impossible, and nothing left', () => {
  const s = G.courseSummary([{ score: 90, weight: 30 }, { score: 70, weight: 30 }]); // 48 of 60 earned
  assert.deepEqual(plain(G.needed(s, 80)), { status: 'possible', score: 80 });
  assert.deepEqual(plain(G.needed(s, 85)), { status: 'possible', score: 92.5 });
  assert.deepEqual(plain(G.needed(s, 95)), { status: 'impossible', score: 117.5 });
  assert.deepEqual(plain(G.needed(s, 40)), { status: 'secured', score: 0 });
  const full = G.courseSummary([{ score: 70, weight: 100 }]);
  assert.equal(G.needed(full, 90).status, 'closed');
});

test('GPA is weighted by credits and skips courses without marks or credits', () => {
  const courses = [{ id: 'a', credits: 6 }, { id: 'b', credits: 3 }, { id: 'c', credits: 5 }, { id: 'd', credits: 0 }];
  const grades = [
    { courseId: 'a', score: 96, weight: 50 },  // A  4.0 × 6
    { courseId: 'b', score: 72, weight: 100 }, // C+ 2.33 × 3
    { courseId: 'd', score: 40, weight: 100 }  // 0 credits: ignored
  ];
  const r = G.gpa(courses, grades);
  assert.equal(r.credits, 9);
  assert.equal(r.gpa, 3.44); // (24 + 6.99) / 9
  assert.equal(G.gpa(courses, []).gpa, null);
});

test('grades belong to a course and are deleted with it (CASCADE)', () => {
  const { DB } = UT;
  DB.init({ prefix: 'test.grades.', seed: false });
  const c = DB.insert('courses', { name: 'Physics', color: '#336699', credits: 5 });
  DB.insert('grades', { courseId: c.id, title: 'Midterm', score: 88, weight: 30 });
  assert.throws(() => DB.insert('grades', { courseId: c.id, title: 'Too much', score: 120, weight: 10 }));
  assert.throws(() => DB.insert('grades', { courseId: 'crs_missing', title: 'Orphan', score: 50, weight: 10 }));
  DB.remove('courses', c.id);
  assert.equal(DB.count('grades'), 0);
  assert.equal(DB.count('activity', (a) => a.entity === 'grades'), 0); // grade edits do not flood "Recent activity"
});
