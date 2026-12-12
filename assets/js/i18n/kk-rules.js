/* UniTask — Қазақша: counted nouns, date words and patterns for strings with numbers or names.
 * Kazakh nouns keep the singular after a number ("3 тапсырма").
 * Whole-string translations are in kk-1.js and kk-2.js. */
(function (UT) {
  'use strict';

  const tr = (s) => UT.I18n.tr(s);
  const n = (x, noun) => UT.I18n.n(Number(x), noun);
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const low = (s) => s[0].toLowerCase() + s.slice(1);

  const NOUN = { task: 'Тапсырма', note: 'Жазба', course: 'Курс', class: 'Сабақ', mark: 'Баға', subtask: 'Ішкі тапсырма' };
  const VERB = { Added: 'қосылды', Edited: 'өзгертілді', Completed: 'орындалды', Reopened: 'қайта ашылды', Deleted: 'жойылды' };
  const field = (f) => `«${tr(f)}»`;

  UT.I18N_DICTS.kk = {
    exact: {
      Deadline: 'Мерзімі',
      'Everything is stored in this browser’s': 'Барлығы осы браузердің',
      'Storage is blocked in this browser': 'Бұл браузерде жад бұғатталған',
      'High priority': 'Жоғары басымдық',
      'Medium priority': 'Орташа басымдық',
      'Low priority': 'Төмен басымдық',
      'Add to schedule': 'Кестеге қосу',
      'Schedule (classes)': 'Кесте (сабақтар)',
      '/ week': '/ апта',
      h: 'сағ',
      tasks: 'тапсырмалар', subtasks: 'ішкі тапсырмалар', courses: 'курстар', classes: 'сабақтар', notes: 'жазбалар', grades: 'бағалар', focusSessions: 'фокус сессиялары'
    },
    counted: {
      'study block|study blocks': ['оқу блогы'],
      'task|tasks': ['тапсырма'],
      'open task|open tasks': ['ашық тапсырма'],
      'completed task|completed tasks': ['орындалған тапсырма'],
      'high-priority task|high-priority tasks': ['маңызды тапсырма'],
      'subtask|subtasks': ['ішкі тапсырма'],
      'deadline|deadlines': ['мерзім'],
      'open deadline|open deadlines': ['ашық мерзім'],
      'class|classes': ['сабақ'],
      'weekly class|weekly classes': ['апталық сабақ'],
      'course|courses': ['курс'],
      'credit|credits': ['кредит'],
      'note|notes': ['жазба'],
      'pinned note|pinned notes': ['бекітілген'],
      'mark|marks': ['баға'],
      'day|days': ['күн'],
      'active day|active days': ['белсенді күн'],
      'focus session|focus sessions': ['фокус сессиясы']
    },
    words: {
      Mon: 'Дс', Tue: 'Сс', Wed: 'Ср', Thu: 'Бс', Fri: 'Жм', Sat: 'Сн', Sun: 'Жк',
      mon: 'дс', tue: 'сс', wed: 'ср', thu: 'бс', fri: 'жм', sat: 'сн', sun: 'жк',
      Jan: 'қаң', Feb: 'ақп', Mar: 'нау', Apr: 'сәу', May: 'мам', Jun: 'мау',
      Jul: 'шіл', Aug: 'там', Sep: 'қыр', Oct: 'қаз', Nov: 'қар', Dec: 'жел',
      jan: 'қаң', feb: 'ақп', mar: 'нау', apr: 'сәу', may: 'мам', jun: 'мау',
      jul: 'шіл', aug: 'там', sep: 'қыр', oct: 'қаз', nov: 'қар', dec: 'жел'
    },
    patterns: [
      [/^([\d.]+) h planned$/, 'Жоспар: $1 сағ'],
      [/^Free slot: (.+)\. Review and save to reserve it\.$/, 'Бос уақыт: $1. Тексеріп, блокты сақтаңыз.'],
      [/^Add study block on (.+)$/, 'Оқу блогын қосу: $1'],
      [/^Status of (.+)$/, 'Күйі: $1'],
      [/^Overlaps with study block on (.+)$/, 'Оқу блогымен қабаттасады: $1'],

      // labels that carry a user's title
      [/^(.+)\. Enter to edit, Shift and arrow keys to move$/, '$1. Enter — өңдеу, Shift және бағыттауыштар — жылжыту'],
      [/^Complete (.+)$/, 'Орындау: $1'],
      [/^Delete (.+)$/, 'Жою: $1'],
      [/^Edit (.+)$/, 'Өңдеу: $1'],
      [/^Open note (.+)$/, 'Жазбаны ашу: $1'],
      [/^Target grade for (.+)$/, 'Курс бойынша мақсат: $1'],
      [/^Moved to “(.+)”$/, (_, s) => `«${tr(s)}» бағанына жылжытылды`],
      [/^Add class on (\w+) at (\d+:\d\d)$/, (_, d, t) => `Сабақ қосу: ${low(tr(d))}, ${t}`],
      [/^(Good morning|Good afternoon|Good evening|Good night), (.+) 👋$/, (_, g, name) => `${tr(g)}, ${name === 'Student' ? 'студент' : name} 👋`],
      [/^(Added|Edited|Completed|Reopened|Deleted) (task|note|course|class|mark|subtask)$/, (_, v, k) => `${NOUN[k]} ${VERB[v]}`],
      [/^Created (.+)$/, (_, s) => `Құрылды: ${tr(s)}`],
      [/^Updated (.+)$/, (_, s) => `Өзгертілді: ${tr(s)}`],
      [/^\.\s+Next up:$/, '. Келесісі:'],
      [/^for instant loading and offline work\.\s+Used:$/, 'ішінде жылдам жүктеу және офлайн жұмыс үшін сақтайды. Қолданылды:'],
      [/^— nothing is sent to a server\.\s+Used:$/, 'ішінде сақталады — серверге ештеңе жіберілмейді. Қолданылды:'],
      [/^— data lives in memory and is lost when the tab closes\.\s+Used:$/, '— деректер жадта тұрады және қойынды жабылғанда жоғалады. Қолданылды:'],
      // dates and durations
      [/^\((.+)\)(\.?)$/, (_, s, dot) => `(${low(tr(cap(s)))})${dot}`],
      [/^In (\d+) days$/, '$1 күннен кейін'],
      [/^(\d+) days overdue$/, '$1 күн кешікті'],
      [/^(\d+) min ago$/, '$1 мин бұрын'],
      [/^(\d+) h ago$/, '$1 сағ бұрын'],
      [/^(\d+) days ago$/, '$1 күн бұрын'],
      [/^(\d+)h (\d+)m$/, '$1\u00a0сағ $2\u00a0мин'],
      [/^([\d.]+) ?h$/, '$1 сағ'],
      [/^(\d+) min$/, '$1 мин'],
      [/^(\d+) min focus$/, '$1 мин фокус'],
      [/^([\d.]+) h in class$/, 'сабақта $1 сағ'],
      [/^current streak (\d+) days?$/, 'қазіргі қатар $1 күн'],
      // dashboard and progress
      [/^in the next (\d+) days( and)?(\.?)$/, (_, x, and, dot) => `алдағы ${x} күнде${and ? ', сондай-ақ' : ''}${dot}`],
      [/^Nothing due in the next (\d+) days\. Enjoy the free time!$/, 'Алдағы $1 күнде мерзім жоқ. Демалыңыз!'],
      [/^Due in (\d+) days$/, 'Алдағы $1 күнде'],
      [/^(\d+) overdue$/, '$1 мерзімі өткен'],
      [/^(\d+) tasks? (?:done|completed)$/, '$1 тапсырма орындалды'],
      [/^(\d+) tasks? finished in the last 7 days$/, 'Соңғы 7 күнде $1 тапсырма орындалды'],
      [/^(\d+) tasks? due by tomorrow$/, 'Ертеңге дейін: $1 тапсырма'],
      [/^(\d+)% of tasks completed$/, 'Тапсырмалардың $1% орындалды'],
      [/^(\d+)% of all tasks$/, 'барлық тапсырманың $1%'],
      [/^([▲▼]) (\d+) vs the week before$/, 'өткен аптамен салыстырғанда $1 $2'],
      [/^(\d+) of (\d+) finished before the deadline$/, '$2 тапсырманың $1 уақытында орындалды'],
      [/^estimated across (\d+) open tasks?$/, (_, x) => `${n(x, 'open task')} бойынша болжам`],
      [/^(\d+) of (\d+) tasks completed$/, '$2 тапсырманың $1 орындалды'],
      [/^(\d+) of (\d+) tasks$/, '$2 тапсырманың $1'],
      [/^(\d+) of (\d+) done$/, '$1 / $2 орындалды'],
      [/^(\d+)% done$/, '$1% орындалды'],
      [/^(\d+) done$/, '$1 орындалды'],
      [/^(\d+) class(?:es)? per week$/, 'аптасына $1 сабақ'],
      [/^(\d+) deadlines? need attention$/, 'Назар аударыңыз: $1 мерзім'],
      [/^(\d+) unread$/, '$1 оқылмаған'],
      [/^Exported (\d+) deadlines? and (\d+) weekly class(?:es)?$/, 'Экспортталды: $1 мерзім және $2 апталық сабақ'],
      [/^Overlaps with (.+) \((.+)\)$/, (_, a, b) => `${a === 'another class' ? 'Басқа сабақпен' : `«${a}» сабағымен`} қабаттасады (${b})`],
      // grades and focus
      [/^GPA ([\d.]+) of 4$/, 'GPA $1 / 4'],
      [/^Weighted by (\d+) credits? across (\d+) graded courses?\.$/, '$2 бағаланған курс бойынша $1 кредитпен есептелді.'],
      [/^([\d.]+) points earned, ([\d.]+) lost, ([\d.]+) still open$/, 'Жиналды $1, жоғалды $2, әлі ашық $3'],
      [/^([\d.]+) earned$/, '$1 жиналды'],
      [/^([\d.]+) lost$/, '$1 жоғалды'],
      [/^([\d.]+) open$/, '$1 ашық'],
      [/^([\d.]+) points$/, '$1 балл'],
      [/^on the remaining ([\d.]+)%\.$/, 'қалған $1% бойынша.'],
      [/^— the best possible result is ([\d.]+)%\.$/, '— ең жоғары мүмкін нәтиже $1%.'],
      [/^Only ([\d.]+)% of this course is still ungraded$/, 'Бұл курстың тек $1% бағаланбаған'],
      [/^(\d+) of (\d+) rounds before a long break$/, 'Ұзақ үзіліске дейін $1 / $2 раунд'],
      [/^Great work — (\d+) rounds done! Take a (\d+)-minute break\.$/, 'Тамаша — $1 раунд аяқталды! $2 минут демалыңыз.'],
      [/^Focus round done\. Take a (\d+)-minute break\.$/, 'Фокус раунды аяқталды. $1 минут демалыңыз.'],
      // settings and data
      [/^Showing (\d+) of (\d+) rows from$/, '$2 жолдың $1 көрсетілген, кесте:'],
      [/^([\d.]+) KB$/, '$1 КБ'],
      [/^(\d+) B$/, '$1 Б'],
      [/^schema v(\d+)$/, 'схема v$1'],
      [/^(\d+) broken reference\(s\) found$/, 'Бұзылған сілтемелер: $1'],
      [/^(\d+) broken foreign key reference\(s\)$/, 'Бұзылған сыртқы кілттер: $1'],
      [/^This replaces all current data with: (.+)\.$/, 'Барлық ағымдағы деректер мынамен ауыстырылады: $1.'],
      [/^A change could not be saved: (.+)$/, (_, m) => `Өзгерісті сақтау мүмкін болмады: ${tr(m)}`],
      [/^Import failed: (.+)$/, (_, m) => `Импорт қатесі: ${tr(m)}`],
      // form validation (db.js)
      [/^(\w+) is required$/, (_, f) => `${field(f)} өрісін толтырыңыз`],
      [/^(\w+) must be at most (\d+) characters$/, (_, f, x) => `${field(f)}: ${x} таңбадан аспауы керек`],
      [/^(\w+) must be a (whole )?number$/, (_, f, w) => `${field(f)}: ${w ? 'бүтін ' : ''}сан болуы керек`],
      [/^(\w+) must be ([≥≤]) (.+)$/, (_, f, op, x) => `${field(f)}: мәні ${op} ${x} болуы керек`],
      [/^(\w+) must be one of: (.+)$/, (_, f, v) => `${field(f)}: тек ${v}`],
      [/^(\w+) has an invalid \w+ format$/, (_, f) => `${field(f)}: пішімі қате`],
      [/^(\w+) is not a valid timestamp$/, (_, f) => `${field(f)}: күні қате`],
      [/^Linked \w+ does not exist \((.+)\)$/, 'Байланысты жазба табылмады ($1)']
    ]
  };
})(globalThis.UT = globalThis.UT || {});
