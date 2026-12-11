/* Unit tests for the activity heatmap helpers (assets/js/heatmap.js). Run with:  npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, plain } = require('./load-app');

const { UT } = loadApp(['heatmap.js']);
const H = UT.Heatmap;
const at = (iso, h = 12) => new Date(`${iso}T${String(h).padStart(2, '0')}:00:00`).toISOString();

test('activity per local day combines completed tasks and focus minutes', () => {
  const byDay = H.activityByDay(
    [{ completedAt: at('2026-12-10') }, { completedAt: at('2026-12-10', 23) }, { completedAt: null }],
    [{ startedAt: at('2026-12-10', 9), minutes: 25 }, { startedAt: at('2026-12-11', 8), minutes: 50 }]
  );
  assert.deepEqual(plain(byDay), { '2026-12-10': { tasks: 2, minutes: 25 }, '2026-12-11': { tasks: 0, minutes: 50 } });
});

test('streaks: current run survives until today is over, longest run and active days', () => {
  const day = { tasks: 1, minutes: 0 };
  const byDay = { '2026-11-01': day, '2026-11-02': day, '2026-11-03': day, '2026-11-04': day, '2026-12-09': day, '2026-12-10': day };
  assert.deepEqual(plain(H.streaks(byDay, '2026-12-11')), { current: 2, longest: 4, activeDays: 6 }); // today not active yet
  assert.deepEqual(plain(H.streaks({ ...byDay, '2026-12-11': day }, '2026-12-11')), { current: 3, longest: 4, activeDays: 7 });
  assert.equal(H.streaks(byDay, '2026-12-12').current, 0); // a missed day breaks the streak
  assert.deepEqual(plain(H.streaks({}, '2026-12-11')), { current: 0, longest: 0, activeDays: 0 });
});

test('streaks cross month and year boundaries', () => {
  const day = { tasks: 0, minutes: 25 };
  const byDay = { '2026-12-30': day, '2026-12-31': day, '2027-01-01': day };
  assert.deepEqual(plain(H.streaks(byDay, '2027-01-01')), { current: 3, longest: 3, activeDays: 3 });
});
