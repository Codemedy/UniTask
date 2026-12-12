> Historical notes for the standalone branch before integration. The merged app also supports Node.js/SQLite accounts, sync, reminders, grades, drag-and-drop and three languages. See README.md for the current version.

# UniTask - Sprint review speaking notes

Suggested roles for a simulated two-week sprint review. These scripts describe the delivered version; practise the demo and use first-person ownership only for work you can explain. About 45-65 seconds per person at a natural pace.

## Arslan - Team lead and QA

Our goal for this sprint was to make UniTask more useful after a student adds a deadline. Before, students could see their tasks and classes, but they still had to decide when to study. The new version connects these steps.

We divided the scope into the study planner, the focus timer, and improvements to tasks and notes. My main focus is how these parts work together. For example, a study block should not overlap a class, and a timer should continue correctly after a page reload.

The data and timing rules now have 24 automated tests. We also check the main screens at desktop and mobile sizes. We kept the existing technology so the demo is easy to run. The main limitation is still local storage: users cannot share their data between devices yet.

Show: Dashboard, then open Study planner. Refer to TEST_REPORT.md for the actual browser-check result.

## Ruslan - Data layer / backend role

My part is the data logic behind the new features. In this prototype, that logic runs in the browser. We do not have a separate backend server yet.

There are two new data tables: study blocks and focus sessions. A study block stores the date, start time, end time and an optional task link. Before saving, the app checks whether that time overlaps a class or another block.

For the timer, we save the end time instead of only counting seconds on the screen. This lets the timer continue after a reload. When it ends, we save a session in the history. If a task is deleted, the session stays, but its task link is removed.

We also added a migration from the previous data version, so existing tasks and notes are preserved. JSON backups now include the new tables as well.

Show: a conflicting study block, then focus history / Settings backup controls.

## Amirkhan - Frontend

My part is connecting the new features to the interface. The planner now shows classes, study blocks and deadlines together. Students can add a block, edit it, or move to another week without changing pages.

The task page also has a board view. It has three columns: To do, In progress and Done. Students can change a task's status directly from its card, and the progress data updates from the same saved record.

The focus page has task selection, a timer, pause and resume controls, and recent sessions. A small timer in the sidebar stays visible when the user opens another page.

Finally, students can download their schedule as a calendar file. This is a one-time export, so we clearly explain that it is not live Google Calendar sync.

Show: Tasks > Board, change one status, then start and pause a focus timer.

## Arsen - UI/UX

My focus is making these features easy to understand. The main problem was that a student could see a deadline, but there was no clear next step. Now the flow is simple: choose a task, find time to study, and start a focus session.

In the planner, classes, study blocks and deadlines look different, so users can tell them apart quickly. If a time overlaps a class, the message names that class and shows its time. The Find a free hour button offers an alternative, but the student still decides whether to save it.

For the task board, we use a status menu instead of making users depend on dragging cards. Notes also have three starting templates, so students do not always begin with an empty page. Selecting a template will not replace text they have already written.

We also made the new layouts adapt to smaller screens and improved keyboard navigation in dialogs. The next step would be a short usability test with real students to see where they still hesitate.

Show: planner conflict message and free-hour button; Notes > New note > Exam revision.

## Short answers to likely questions

**What is actually new?** A dated study planner, a persistent focus timer with history, a task board, calendar export and note templates. Existing CRUD, themes and course statistics were already in the previous version.

**Where is the backend?** There is no server in this version. The data layer handles validation, relationships and storage inside the browser. A server API would be a later step.

**Does the timer work if I close the browser?** It saves an end time. When I return, it checks that time and records the completed session. It does not send an alert while the app is closed.

**Is the free-hour suggestion AI?** No. It checks possible slots against existing classes and study blocks, in fifteen-minute steps.

**Why not drag and drop?** The status menu works with a keyboard and on touch screens. Dragging could be an extra option later.

**Is the calendar connected to Google?** No. We export an ICS file that can be imported into a calendar app. Changes are not automatically synced.

**How do you protect existing data?** The migration keeps existing record IDs. Import validation runs before table data is written. We also provide JSON backups.

**Did you test with real users?** Not as part of this delivered update. Automated checks and browser checks are documented. A real student usability session is our proposed next step.
