> Historical notes for the standalone branch before integration. The merged app also supports Node.js/SQLite accounts, sync, reminders, grades, drag-and-drop and three languages. See README.md for the current version.

# UniTask v2 - Study workspace

Base: 7450354b1ff1739389a96f3bff5aa0c1854bc705. Existing pages and the vanilla JS stack are retained.

## New user actions

1. Create, edit and delete dated study blocks, optionally linked to tasks.
2. View weekly classes, study blocks and open deadlines together; inspect planned hours and heavy days.
3. Find an available one-hour slot, considering classes and other study blocks. Suggestions are reviewed before saving.
4. Prevent overlapping study blocks and classes. Adding a weekly class also checks future study blocks.
5. Start a task-linked focus session, pause, resume, reset, or take a five-minute break.
6. Review completed focus sessions and minutes today / in the last seven days.
7. Switch Tasks between list and three-column board; move tasks through status menus.
8. Export an ICS calendar containing recurring classes, dated study blocks and incomplete-task deadlines.
9. Start notes from lecture, exam revision or project meeting templates.

## Data and usability work

- Schema version 2 adds studyBlocks and focusSessions; existing storage prefix and IDs are retained.
- A deleted task unlinks its study blocks and focus sessions instead of deleting their history.
- Import validates before writing table contents; rejected validation leaves existing persisted records unchanged.
- Import resets the active timer; completed sessions are preserved.
- Focus timers store an absolute end time and remaining time while paused. A session ID prevents duplicate completion in the normal single-tab workflow.
- Due today excludes overdue tasks. Next 7 days includes today through seven days ahead.
- Dialogs keep Tab navigation inside the dialog and close with Escape.
- Existing note text is not replaced when another template is selected.

## Practical limits

- Browser-local prototype: no server, login, shared accounts or cross-device sync. Use one tab for edits and timers; multi-tab conflict resolution is not implemented.
- Clearing browser storage deletes local records. Export a JSON backup in Settings; opening a different origin or file may use separate storage.
- The focus timer records elapsed time, not attention. While the app is closed, completion is recorded on the next visit. No background push notifications.
- ICS is a downloadable snapshot with local floating times. Classes repeat weekly without a semester end date. Import into a separate calendar for demo; calendar applications may handle repeat imports differently.
- Slot search is a simple 15-minute-step scan, not AI or automatic scheduling. Heavy-day feedback uses an eight-hour threshold.
- No full accessibility audit or cross-browser certification. PostgreSQL schema is documentation, not a deployed database.
- Storage quota failures and concurrent edits remain browser-storage limitations.

## Validation

Run npm test for 24 unit tests. Browser scenarios and current run result are recorded in TEST_REPORT.md.
