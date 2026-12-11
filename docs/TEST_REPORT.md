# Validation report - UniTask v2

Run date: 11 December 2026. Tests use a fresh, isolated browser profile with demo data. No real user records were modified.

## Automated data and business rules

`npm test`: **24 passed, 0 failed** (Node 24).

Covers existing CRUD, foreign keys, deletion, completion tracking, escaping, backup round-trips, v1-to-v2 migration, valid dates, schedule conflicts and touching boundaries, free-slot search, week summaries, timer pause/resume/reset and reload completion, duplicate-session prevention, calendar escaping and UTF-8 line folding. Rejected import validation is checked against persisted storage bytes, not just the in-memory cache.

## Browser checks

`node scripts/smoke-browser.cjs`: **14 checks passed** in headless Chromium 145 through Playwright. Desktop width 1440px; mobile layout width 390px.

1. Create a study block using a free-slot suggestion, then reload and verify it remains.
2. Submit an overlapping block; show the conflict and keep the existing record count.
3. Wrap keyboard focus forward/backward within a modal; close it with Escape.
4. Download ICS; verify recurring classes and the new study block are included.
5. Move a board task to Done; verify status and completion timestamp.
6. Verify Due today excludes other dates.
7. Apply a note template, protect existing content, and save the note.
8. Pause a focus timer, reload, resume, and check the sidebar indicator.
9. Simulate elapsed time in the automated test only; record one session across repeated ticks and reload.
10. Confirm reset discards an active break.
11. Load all nine routes at 1440px without horizontal page overflow.
12. Load all nine routes at 390px without horizontal page overflow.
13. Render the planner in dark theme.
14. Observe no page runtime errors.

An existing mobile Settings overflow was found and fixed: grid tracks now shrink, and the data table scrolls within its card. The full browser suite was rerun after this fix.

## Scope of verification

These are functional checks, not evidence of a real-user study, a full accessibility audit, security certification, or cross-browser testing. Safari/Firefox and real mobile devices have not been tested. The focus test advances the saved end time; it does not prove actual human attention or background notification delivery.
