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
  // RFC 5545: escaped text, CRLF, UTF-8-safe folded content lines.
  const escapeICS = value => String(value || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
  function foldICS(line) {
    let result = '', count = 0;
    for (const char of line) {
      const bytes = new TextEncoder().encode(char).length;
      if (count + bytes > 74) { result += '\r\n '; count = 1; }
      result += char; count += bytes;
    }
    return result;
  }
  function calendarText() {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UniTask//Study Workspace//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:UniTask'];
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const date = iso => iso.replace(/-/g, '');
    const datetime = (iso, time) => date(iso) + 'T' + time.replace(':', '') + '00';
    const event = (id, title, fields) => lines.push('BEGIN:VEVENT', `UID:${id}@unitask.local`, `DTSTAMP:${stamp}`, `SUMMARY:${escapeICS(title)}`, ...fields, 'END:VEVENT');
    const monday = U.startOfWeek(new Date());
    DB.all('classes').forEach(c => {
      const iso = U.toISODate(U.addDays(monday, c.day - 1));
      const course = DB.get('courses', c.courseId);
      event(c.id, (course ? course.name : 'Class') + ' · ' + U.capitalize(c.kind), [
        `DTSTART:${datetime(iso, c.startTime)}`, `DTEND:${datetime(iso, c.endTime)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${['MO','TU','WE','TH','FR','SA','SU'][c.day-1]}`, `LOCATION:${escapeICS(c.location)}`
      ]);
    });
    DB.all('studyBlocks').forEach(b => event(b.id, 'Study: ' + b.title, [`DTSTART:${datetime(b.date, b.startTime)}`, `DTEND:${datetime(b.date, b.endTime)}`]));
    DB.all('tasks', { where: t => t.status !== 'done' && t.dueDate }).forEach(t => event(t.id, 'Deadline: ' + t.title,
      t.dueTime ? [`DTSTART:${datetime(t.dueDate, t.dueTime)}`, 'DURATION:PT15M'] : [`DTSTART;VALUE=DATE:${date(t.dueDate)}`, `DTEND;VALUE=DATE:${date(U.toISODate(U.addDays(U.parseDate(t.dueDate), 1)))}`]));
    lines.push('END:VCALENDAR');
    return lines.map(foldICS).join('\r\n') + '\r\n';
  }
  function downloadCalendar() {
    const url = URL.createObjectURL(new Blob([calendarText()], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'unitask-calendar.ics';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    UT.UI.toast('Calendar downloaded. Import it in your calendar app; this is not live sync.', 'success');
  }
  UT.Study = { conflicts, saveBlock, suggestSlot, weekSummary, calendarText, downloadCalendar };
})(globalThis.UT = globalThis.UT || {});
