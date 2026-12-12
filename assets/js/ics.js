/* UniTask — iCalendar (.ics, RFC 5545) export
 * Open tasks become events on their deadline (with a reminder), weekly classes become
 * repeating events. Times are "floating" (no time zone): a calendar app shows them in
 * the student's local time, the same way UniTask does. Unit-tested in tests/ics.test.js.
 */
(function (UT) {
  'use strict';

  const { U } = UT;
  const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const KIND = { lecture: 'Lecture', practice: 'Practice', lab: 'Lab', seminar: 'Seminar' };

  const text = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const date = (iso) => iso.replace(/-/g, '');
  const dateTime = (iso, hhmm) => `${date(iso)}T${hhmm.replace(':', '')}00`;
  const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

  const bytes = (ch) => new TextEncoder().encode(ch).length;

  /** Lines longer than 75 octets are folded: CRLF + one space (RFC 5545 §3.1).
   *  Counted in UTF-8 bytes and never inside a character (Cyrillic, emoji). */
  function fold(line) {
    const out = [];
    let cur = '';
    let size = 0;
    for (const ch of line) {
      const n = bytes(ch);
      if (size + n > 75) { out.push(cur); cur = ' '; size = 1; }
      cur += ch;
      size += n;
    }
    out.push(cur);
    return out.join('\r\n');
  }

  /**
   * @param {{tasks, classes, courses}} data  rows from the DB
   * @param {Date} now                         DTSTAMP and the week the classes start in
   */
  function build({ tasks, classes, courses, studyBlocks = [] }, now = new Date()) {
    const course = new Map(courses.map((c) => [c.id, c]));
    const dtstamp = stamp(now);
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UniTask//Student Planner//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:UniTask'];

    tasks.filter((t) => t.dueDate && t.status !== 'done').forEach((t) => {
      const c = course.get(t.courseId);
      lines.push('BEGIN:VEVENT', `UID:${t.id}@unitask`, `DTSTAMP:${dtstamp}`);
      // a 30-minute slot; DURATION (not DTEND) so a 23:59 deadline may run past midnight
      if (t.dueTime) lines.push(`DTSTART:${dateTime(t.dueDate, t.dueTime)}`, 'DURATION:PT30M');
      else lines.push(`DTSTART;VALUE=DATE:${date(t.dueDate)}`, `DTEND;VALUE=DATE:${date(U.toISODate(U.addDays(U.parseDate(t.dueDate), 1)))}`);
      lines.push(`SUMMARY:${text(`Due: ${t.title}`)}`);
      const desc = [c ? `Course: ${c.name}` : '', `Priority: ${t.priority}`, t.description || ''].filter(Boolean).join('\n');
      lines.push(`DESCRIPTION:${text(desc)}`);
      if (c) lines.push(`CATEGORIES:${text(c.name)}`);
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(t.title)}`, 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT');
    });

    const monday = U.addDays(now, 1 - U.isoWeekday(now));
    classes.forEach((k) => {
      const c = course.get(k.courseId);
      const first = U.toISODate(U.addDays(monday, k.day - 1));
      lines.push('BEGIN:VEVENT', `UID:${k.id}@unitask`, `DTSTAMP:${dtstamp}`,
        `DTSTART:${dateTime(first, k.startTime)}`, `DTEND:${dateTime(first, k.endTime)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[k.day - 1]}`,
        `SUMMARY:${text(`${c ? c.name : 'Class'} (${KIND[k.kind] || k.kind})`)}`);
      if (k.location) lines.push(`LOCATION:${text(k.location)}`);
      if (c && c.teacher) lines.push(`DESCRIPTION:${text(`Teacher: ${c.teacher}`)}`);
      lines.push('END:VEVENT');
    });

    for (const b of studyBlocks) {
      lines.push('BEGIN:VEVENT', 'UID:' + b.id + '@unitask', 'DTSTAMP:' + dtstamp,
        'DTSTART:' + dateTime(b.date, b.startTime), 'DTEND:' + dateTime(b.date, b.endTime),
        'SUMMARY:' + text('Study: ' + b.title), 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  function download(data) {
    const blob = new Blob([build(data)], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `unitask-${U.todayISO()}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  UT.ICS = { build, download };
})(globalThis.UT = globalThis.UT || {});
