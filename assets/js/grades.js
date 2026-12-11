/* UniTask — grade maths (no DOM, unit-tested in tests/grades.test.js)
 * Uses the credit-technology scale of Kazakhstan universities (percent → letter → GPA points).
 * A course grade is the weighted average of its marks; GPA is the credit-weighted
 * average of the course grade points.
 */
(function (UT) {
  'use strict';

  /* [min %, letter, points] from best to worst */
  const SCALE = [
    [95, 'A', 4.0], [90, 'A-', 3.67], [85, 'B+', 3.33], [80, 'B', 3.0], [75, 'B-', 2.67],
    [70, 'C+', 2.33], [65, 'C', 2.0], [60, 'C-', 1.67], [55, 'D+', 1.33], [50, 'D', 1.0], [0, 'F', 0]
  ];
  const round1 = (n) => Math.round(n * 10) / 10;

  function letter(pct) {
    const [min, name, points] = SCALE.find(([m]) => pct >= m);
    return { min, letter: name, points };
  }

  /** Summary of one course from its marks ({score, weight} in percent). */
  function courseSummary(marks) {
    const weight = Math.min(100, marks.reduce((s, m) => s + m.weight, 0));
    const earned = marks.reduce((s, m) => s + m.score * m.weight, 0) / 100; // points of the final 100
    const current = weight ? round1((earned / weight) * 100) : null;      // average so far
    const remaining = round1(100 - weight);
    return {
      count: marks.length,
      weight: round1(weight),
      remaining,
      earned: round1(earned),
      current,
      maxPossible: round1(Math.min(100, earned + remaining)),
      grade: current === null ? null : letter(current)
    };
  }

  /** Score needed on the not-yet-graded part to finish with at least `target` %.
   *  status: 'secured' (already guaranteed) | 'possible' | 'impossible' | 'closed' (nothing left) */
  function needed(summary, target) {
    if (summary.earned >= target) return { status: 'secured', score: 0 };
    if (!summary.remaining) return { status: 'closed', score: null };
    const score = Math.ceil(((target - summary.earned) / summary.remaining) * 1000) / 10;
    return score > 100 ? { status: 'impossible', score } : { status: 'possible', score };
  }

  /** Credit-weighted GPA over courses that have at least one mark. */
  function gpa(courses, grades) {
    let points = 0;
    let credits = 0;
    const perCourse = courses.map((c) => {
      const s = courseSummary(grades.filter((g) => g.courseId === c.id));
      if (s.grade && c.credits) { points += s.grade.points * c.credits; credits += c.credits; }
      return { course: c, summary: s };
    });
    return { gpa: credits ? Math.round((points / credits) * 100) / 100 : null, credits, perCourse };
  }

  UT.Grades = { SCALE, letter, courseSummary, needed, gpa };
})(globalThis.UT = globalThis.UT || {});
