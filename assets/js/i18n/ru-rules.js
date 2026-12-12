/* UniTask — Русский: counted nouns, date words and patterns for strings with numbers or names.
 * Whole-string translations are in ru-1.js and ru-2.js. */
(function (UT) {
  'use strict';

  const tr = (s) => UT.I18n.tr(s);
  const n = (x, noun) => UT.I18n.n(Number(x), noun);
  const pl = (x, forms) => `${x} ${UT.I18n.plural(Number(x), forms)}`;
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const low = (s) => s[0].toLowerCase() + s.slice(1);

  // activity feed: "Added task …" → "Задача добавлена …" (the participle agrees with the noun)
  const NOUN = { task: ['Задача', 1], note: ['Заметка', 1], course: ['Курс', 0], class: ['Занятие', 2], mark: ['Оценка', 1], subtask: ['Подзадача', 1] };
  const VERB = {
    Added: ['добавлен', 'добавлена', 'добавлено'],
    Edited: ['изменён', 'изменена', 'изменено'],
    Completed: ['выполнен', 'выполнена', 'выполнено'],
    Reopened: ['открыт заново', 'открыта заново', 'открыто заново'],
    Deleted: ['удалён', 'удалена', 'удалено']
  };
  const field = (f) => `«${tr(f)}»`;

  UT.I18N_DICTS.ru = {
    exact: {
      Deadline: 'Срок',
      'Everything is stored in this browser’s': 'Всё хранится в',
      'Storage is blocked in this browser': 'Хранилище в этом браузере заблокировано',
      'High priority': 'Высокий приоритет',
      'Medium priority': 'Средний приоритет',
      'Low priority': 'Низкий приоритет',
      'Add to schedule': 'Добавить в расписание',
      'Schedule (classes)': 'Расписание (занятия)',
      '/ week': '/ неделя',
      h: 'ч',
      tasks: 'задачи', subtasks: 'подзадачи', courses: 'курсы', classes: 'занятия', notes: 'заметки', grades: 'оценки', focusSessions: 'сессии фокуса'
    },
    counted: {
      'study block|study blocks': ['учебный блок', 'учебных блока', 'учебных блоков'],
      'task|tasks': ['задача', 'задачи', 'задач'],
      'open task|open tasks': ['открытая задача', 'открытые задачи', 'открытых задач'],
      'completed task|completed tasks': ['выполненная задача', 'выполненные задачи', 'выполненных задач'],
      'high-priority task|high-priority tasks': ['задача с высоким приоритетом', 'задачи с высоким приоритетом', 'задач с высоким приоритетом'],
      'subtask|subtasks': ['подзадача', 'подзадачи', 'подзадач'],
      'deadline|deadlines': ['дедлайн', 'дедлайна', 'дедлайнов'],
      'open deadline|open deadlines': ['открытый дедлайн', 'открытых дедлайна', 'открытых дедлайнов'],
      'class|classes': ['занятие', 'занятия', 'занятий'],
      'weekly class|weekly classes': ['еженедельное занятие', 'еженедельных занятия', 'еженедельных занятий'],
      'course|courses': ['курс', 'курса', 'курсов'],
      'credit|credits': ['кредит', 'кредита', 'кредитов'],
      'note|notes': ['заметка', 'заметки', 'заметок'],
      'pinned note|pinned notes': ['закреплённая', 'закреплённые', 'закреплённых'],
      'mark|marks': ['оценка', 'оценки', 'оценок'],
      'day|days': ['день', 'дня', 'дней'],
      'active day|active days': ['активный день', 'активных дня', 'активных дней'],
      'focus session|focus sessions': ['сессия фокуса', 'сессии фокуса', 'сессий фокуса']
    },
    words: {
      Mon: 'Пн', Tue: 'Вт', Wed: 'Ср', Thu: 'Чт', Fri: 'Пт', Sat: 'Сб', Sun: 'Вс',
      mon: 'пн', tue: 'вт', wed: 'ср', thu: 'чт', fri: 'пт', sat: 'сб', sun: 'вс',
      Jan: 'янв', Feb: 'фев', Mar: 'мар', Apr: 'апр', May: 'мая', Jun: 'июн',
      Jul: 'июл', Aug: 'авг', Sep: 'сен', Oct: 'окт', Nov: 'ноя', Dec: 'дек',
      jan: 'янв', feb: 'фев', mar: 'мар', apr: 'апр', may: 'мая', jun: 'июн',
      jul: 'июл', aug: 'авг', sep: 'сен', oct: 'окт', nov: 'ноя', dec: 'дек'
    },
    patterns: [
      [/^([\d.]+) h planned$/, 'Запланировано: $1 ч'],
      [/^Free slot: (.+)\. Review and save to reserve it\.$/, 'Свободно: $1. Проверьте время и сохраните блок.'],
      [/^Add study block on (.+)$/, 'Запланировать учёбу на $1'],
      [/^Status of (.+)$/, 'Статус: $1'],
      [/^Overlaps with study block on (.+)$/, 'Пересечение с учебным блоком: $1'],

      // labels that carry a user's title
      [/^(.+)\. Enter to edit, Shift and arrow keys to move$/, '$1. Enter — изменить, Shift и стрелки — переместить'],
      [/^Complete (.+)$/, 'Выполнить: $1'],
      [/^Delete (.+)$/, 'Удалить: $1'],
      [/^Edit (.+)$/, 'Изменить: $1'],
      [/^Open note (.+)$/, 'Открыть заметку: $1'],
      [/^Target grade for (.+)$/, 'Цель по курсу: $1'],
      [/^Moved to “(.+)”$/, (_, s) => `Перемещено в «${tr(s)}»`],
      [/^Add class on (\w+) at (\d+:\d\d)$/, (_, d, t) => `Добавить занятие: ${low(tr(d))}, ${t}`],
      [/^(Good morning|Good afternoon|Good evening|Good night), (.+) 👋$/, (_, g, name) => `${tr(g)}, ${name === 'Student' ? 'студент' : name} 👋`],
      [/^(Added|Edited|Completed|Reopened|Deleted) (task|note|course|class|mark|subtask)$/, (_, v, k) => `${NOUN[k][0]} ${VERB[v][NOUN[k][1]]}`],
      [/^Created (.+)$/, (_, s) => `Создано ${tr(s)}`],
      [/^Updated (.+)$/, (_, s) => `Изменено ${tr(s)}`],
      [/^\.\s+Next up:$/, '. Ближайшая:'],
      [/^for instant loading and offline work\.\s+Used:$/, 'для быстрой загрузки и работы офлайн. Занято:'],
      [/^— nothing is sent to a server\.\s+Used:$/, 'этого браузера — на сервер ничего не отправляется. Занято:'],
      [/^— data lives in memory and is lost when the tab closes\.\s+Used:$/, '— данные хранятся в памяти и пропадут при закрытии вкладки. Занято:'],
      // dates and durations
      [/^\((.+)\)(\.?)$/, (_, s, dot) => `(${low(tr(cap(s)))})${dot}`],
      [/^In (\d+) days$/, (_, x) => `Через ${n(x, 'day')}`],
      [/^(\d+) days overdue$/, (_, x) => `Просрочено на ${n(x, 'day')}`],
      [/^(\d+) min ago$/, '$1 мин назад'],
      [/^(\d+) h ago$/, '$1 ч назад'],
      [/^(\d+) days ago$/, (_, x) => `${n(x, 'day')} назад`],
      [/^(\d+)h (\d+)m$/, '$1\u00a0ч $2\u00a0мин'],
      [/^([\d.]+) ?h$/, '$1 ч'],
      [/^(\d+) min$/, '$1 мин'],
      [/^(\d+) min focus$/, '$1 мин фокуса'],
      [/^([\d.]+) h in class$/, '$1 ч занятий'],
      [/^current streak (\d+) days?$/, (_, x) => `текущая серия ${n(x, 'day')}`],
      // dashboard and progress
      [/^in the next (\d+) days( and)?(\.?)$/, (_, x, and, dot) => `в ближайшие ${pl(x, ['день', 'дня', 'дней'])}${and ? ' и' : ''}${dot}`],
      [/^Nothing due in the next (\d+) days\. Enjoy the free time!$/, 'В ближайшие $1 дн. сроков нет. Отдыхайте!'],
      [/^Due in (\d+) days$/, 'Срок в ближайшие $1 дн.'],
      [/^(\d+) overdue$/, '$1 просрочено'],
      [/^(\d+) tasks? (?:done|completed)$/, (_, x) => pl(x, ['задача выполнена', 'задачи выполнены', 'задач выполнено'])],
      [/^(\d+) tasks? finished in the last 7 days$/, (_, x) => `За 7 дней выполнено: ${n(x, 'task')}`],
      [/^(\d+) tasks? due by tomorrow$/, (_, x) => `До завтра: ${n(x, 'task')}`],
      [/^(\d+)% of tasks completed$/, 'Выполнено $1% задач'],
      [/^(\d+)% of all tasks$/, '$1% всех задач'],
      [/^([▲▼]) (\d+) vs the week before$/, '$1 $2 к прошлой неделе'],
      [/^(\d+) of (\d+) finished before the deadline$/, '$1 из $2 сданы вовремя'],
      [/^estimated across (\d+) open tasks?$/, (_, x) => `оценка для: ${n(x, 'open task')}`],
      [/^(\d+) of (\d+) tasks completed$/, '$1 из $2 задач выполнено'],
      [/^(\d+) of (\d+) tasks$/, '$1 из $2 задач'],
      [/^(\d+) of (\d+) done$/, '$1 из $2 готово'],
      [/^(\d+)% done$/, '$1% готово'],
      [/^(\d+) done$/, '$1 готово'],
      [/^(\d+) class(?:es)? per week$/, (_, x) => `${n(x, 'class')} в неделю`],
      [/^(\d+) deadlines? need attention$/, (_, x) => `Требуют внимания: ${n(x, 'deadline')}`],
      [/^(\d+) unread$/, '$1 непрочитанных'],
      [/^Exported (\d+) deadlines? and (\d+) weekly class(?:es)?$/, (_, a, b) => `Экспортировано: ${n(a, 'deadline')} и ${n(b, 'weekly class')}`],
      [/^Overlaps with (.+) \((.+)\)$/, (_, a, b) => `Пересекается с ${tr(a)} (${b})`],
      // grades and focus
      [/^GPA ([\d.]+) of 4$/, 'GPA $1 из 4'],
      [/^Weighted by (\d+) credits? across (\d+) graded courses?\.$/, (_, a, b) => `С учётом кредитов: ${a}, курсов с оценками: ${b}.`],
      [/^([\d.]+) points earned, ([\d.]+) lost, ([\d.]+) still open$/, 'Набрано $1, потеряно $2, ещё открыто $3'],
      [/^([\d.]+) earned$/, '$1 набрано'],
      [/^([\d.]+) lost$/, '$1 потеряно'],
      [/^([\d.]+) open$/, '$1 открыто'],
      [/^([\d.]+) points$/, '$1 балла'],
      [/^on the remaining ([\d.]+)%\.$/, 'на оставшихся $1%.'],
      [/^— the best possible result is ([\d.]+)%\.$/, '— максимум возможного $1%.'],
      [/^Only ([\d.]+)% of this course is still ungraded$/, 'Без оценки осталось только $1% курса'],
      [/^(\d+) of (\d+) rounds before a long break$/, '$1 из $2 раундов до длинного перерыва'],
      [/^Great work — (\d+) rounds done! Take a (\d+)-minute break\.$/, 'Отлично — $1 раунда позади! Отдохните $2 минут.'],
      [/^Focus round done\. Take a (\d+)-minute break\.$/, 'Раунд фокуса завершён. Отдохните $1 минут.'],
      // settings and data
      [/^Showing (\d+) of (\d+) rows from$/, 'Показано $1 из $2 строк из'],
      [/^([\d.]+) KB$/, '$1 КБ'],
      [/^(\d+) B$/, '$1 Б'],
      [/^schema v(\d+)$/, 'схема v$1'],
      [/^(\d+) broken reference\(s\) found$/, 'Найдено битых ссылок: $1'],
      [/^(\d+) broken foreign key reference\(s\)$/, 'Битых внешних ключей: $1'],
      [/^This replaces all current data with: (.+)\.$/, 'Все текущие данные будут заменены на: $1.'],
      [/^A change could not be saved: (.+)$/, (_, m) => `Не удалось сохранить изменение: ${tr(m)}`],
      [/^Import failed: (.+)$/, (_, m) => `Ошибка импорта: ${tr(m)}`],
      // form validation (db.js)
      [/^(\w+) is required$/, (_, f) => `Заполните поле ${field(f)}`],
      [/^(\w+) must be at most (\d+) characters$/, (_, f, x) => `${field(f)}: не более ${x} символов`],
      [/^(\w+) must be a (whole )?number$/, (_, f, w) => `${field(f)}: нужно ${w ? 'целое ' : ''}число`],
      [/^(\w+) must be ([≥≤]) (.+)$/, (_, f, op, x) => `${field(f)}: значение должно быть ${op} ${x}`],
      [/^(\w+) must be one of: (.+)$/, (_, f, v) => `${field(f)}: допустимо только ${v}`],
      [/^(\w+) has an invalid \w+ format$/, (_, f) => `${field(f)}: неверный формат`],
      [/^(\w+) is not a valid timestamp$/, (_, f) => `${field(f)}: неверная дата`],
      [/^Linked \w+ does not exist \((.+)\)$/, 'Связанная запись не найдена ($1)']
    ]
  };
})(globalThis.UT = globalThis.UT || {});
