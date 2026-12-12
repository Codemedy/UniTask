> Historical notes for the standalone branch before integration. The merged app also supports Node.js/SQLite accounts, sync, reminders, grades, drag-and-drop and three languages. See README.md for the current version.

# Как подготовить защиту за 15 минут

## Запуск

Распакуй весь проект. Открой dist/unitask.html в Chrome или Edge. Для стабильного адреса и хранения данных лучше запустить из папки проекта:

```bash
python3 -m http.server 8088
```

Открой http://localhost:8088. Это приложение без установки npm-пакетов. Исходники доступны в assets/js и assets/css.

Сначала в Settings экспортируй JSON, если в браузере есть важные данные. Не нажимай Reset / Clear для реальных записей. При первом запуске автоматически добавляются демонстрационные курсы, задачи и пары.

## Демонстрация на 4-5 минут

1. **Арслан, 30 секунд:** Dashboard. Объяснить цель: от дедлайна перейти к конкретному времени учёбы. Открыть Study planner.
2. **Руслан, 60 секунд:** Study block. Название “Prepare for physics exam”, дата ближайшего учебного дня. Сначала выбрать время уже существующей пары и нажать Save: появится сообщение с названием и временем конфликта. Нажать Find a free hour, проверить время и сохранить. Объяснить валидацию и хранение.
3. **Амирхан, 60 секунд:** Tasks > Board. Выбрать задачу и изменить Move to на In progress. Затем Focus timer: выбрать эту задачу, Start focus, Pause, обновить страницу, Resume. Не ждать 25 минут. Reset > Discard по завершении демонстрации. Показать Export calendar в Study planner.
4. **Арсен, 60 секунд:** Объяснить единый путь пользователя, различие карточек и понятные ошибки. Notes > New note > Exam revision. Показать готовые поля конспекта. Нажать Cancel, если сохранять не нужно. Уменьшить окно, показать адаптацию Study planner.
5. **Арслан, 20 секунд:** назвать проверки и ограничения. Следующий шаг - тест с настоящими студентами и обсуждение серверной синхронизации.

Не ускоряй таймер скрытой подменой данных на защите. Для истории можно заранее честно завершить 15-минутную сессию, пока готовитесь. История появится после окончания.

## Карточки Trello для новой версии

| Участник | Готовые задачи |
|---|---|
| Arslan | Define sprint acceptance criteria; Review end-to-end study flow; Verify migration and timer regression tests |
| Ruslan | Add study-block and focus-session data models; Implement schedule conflict checks; Persist timer state; Migrate v1 data; Include new tables in backups |
| Amirkhan | Build weekly study planner; Add task-board view; Build focus timer and history screen; Add ICS download action |
| Arsen | Design task-to-study flow; Design conflict and empty-state messages; Add note-template interaction; Improve dialog keyboard flow; Review responsive layouts |

Это распределение ответственности для учебной демонстрации. Перед выступлением каждый должен пройти свои действия и уметь объяснить их.

## Что не заявлять

Не говорить, что есть сервер, авторизация, работа с настоящим Google API, Telegram-уведомления или проведённое исследование с пользователями: в этой версии этого нет. Вместо “backend server” Руслан говорит “data layer”.

## GitHub

Ветка подготовки: sprint2/study-workspace. Отправляйте её без force push. Если доступа к GitHub в рабочем сеансе нет, используйте приложенный git bundle или patch по инструкции GITHUB_HANDOFF.md. Не загружайте ZIP как единственный файл репозитория: нужно загрузить его содержимое или отправить коммит.
