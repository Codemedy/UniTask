/* Study planning and calendar export: pure rules + DB operations, no DOM dependency. */
(function (UT) {
  'use strict';
  const { DB, U } = UT;
  const min = U.timeToMin;
  const overlap = (a, b) => min(a.startTime) < min(b.endTime) && min(b.startTime) < min(a.endTime);
  function conflicts(block, ignoreId) {
    const day = U.isoWeekday(U.parseDate(block.date));
    const classes = DB.all('classes', { where: c => c.day === day && overlap(c, block) });
    const study = DB.all('studyBlocks', { where: b => b.id !== ignoreId && b.date === block.date && overlap(b, block) });
    return classes.map(c => ({ ...c, title: (DB.get('courses', c.courseId) || {}).name || 'Class' })).concat(study);
  }
  function saveBlock(values, id) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date || '') || U.toISODate(U.parseDate(values.date)) !== values.date)
      throw new DB.ValidationError({ date: 'Choose a valid date' });
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(values.startTime || '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(values.endTime || '') || values.endTime <= values.startTime)
      throw new DB.ValidationError({ endTime: 'Choose an end time after the start time' });
    const busy = conflicts(values, id);
    if (busy.length) throw new DB.ValidationError({ startTime: `Overlaps with ${busy[0].title} (${busy[0].startTime}–${busy[0].endTime})` });
    return id ? DB.update('studyBlocks', id, values) : DB.insert('studyBlocks', values);
  }
  function suggestSlot(date, duration = 60, ignoreId) {
    const s = DB.settings();
    let start = min(s.dayStart || '08:00');
    if (date < U.todayISO()) return null;
    if (date === U.todayISO()) start = Math.max(start, Math.ceil((new Date().getHours() * 60 + new Date().getMinutes()) / 15) * 15);
    for (let t = start; t + duration <= min(s.dayEnd || '19:00'); t += 15) {
      const row = { date, startTime: U.minToTime(t), endTime: U.minToTime(t + duration) };
      if (!conflicts(row, ignoreId).length) return row;
    }
    return null;
  }
  function weekSummary(start) {
    return Array.from({ length: 7 }, (_, i) => {
      const date = U.toISODate(U.addDays(U.parseDate(start), i));
      const day = U.isoWeekday(U.parseDate(date));
      const classes = DB.all('classes', { where: c => c.day === day });
      const blocks = DB.all('studyBlocks', { where: b => b.date === date });
      const tasks = DB.all('tasks', { where: t => t.status !== 'done' && t.dueDate === date });
      const duration = list => list.reduce((total, x) => total + min(x.endTime) - min(x.startTime), 0);
      return { date, classes, blocks, tasks, classMinutes: duration(classes), studyMinutes: duration(blocks) };
    });
  }
  const calendarData = () => ({
    tasks: DB.all('tasks'), courses: DB.all('courses'), classes: DB.all('classes'), studyBlocks: DB.all('studyBlocks')
  });
  const calendarText = () => UT.ICS.build(calendarData());
  function downloadCalendar() {
    const data = calendarData();
    if (!data.classes.length && !data.studyBlocks.length && !data.tasks.some(t => t.dueDate && t.status !== 'done')) {
      UT.UI.toast('Nothing to export yet: add deadlines, classes or study blocks first');
      return;
    }
    UT.ICS.download(data);
    UT.UI.toast('Calendar downloaded. Import it in your calendar app; this is not live sync.', 'success');
  }
  UT.Study = { conflicts, saveBlock, suggestSlot, weekSummary, calendarText, downloadCalendar };
})(globalThis.UT = globalThis.UT || {});
