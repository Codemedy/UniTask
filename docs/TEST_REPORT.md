# Integration checks: main + sprint2/study-workspace

- Node 24, npm test: 59 tests passed. Includes accounts, data isolation, SQLite sync, grades, heatmap, notifications, translations, planner conflicts, backups, focus history and calendar export.
- Browser: 17 checks passed in Chromium 145 with an isolated guest profile. The smoke script covers the 11 routes at 390px and 1440px, planner to calendar editing, ICS download, status dropdown and keyboard moves, date filters, modal navigation, note templates, timer persistence, dark mode, Russian and Kazakh planner titles, and runtime errors. Timer expiry is simulated in the test only.
- Existing SQLite database: opened the previous main schema with sample activity and focus records twice using the new server. Records were preserved and SQLite foreign_key_check returned no violations.
- Browser storage: v1 and sprint v2 data are upgraded to schema 3. JSON import preserves completed sessions and resets the running timer.

Run npm test, then start the app with npm start and run BASE_URL=http://localhost:8080 node scripts/smoke-browser.cjs in a second terminal with Playwright and Chromium available. Set BROWSER_PATH if using a separate Chromium binary.

This covers a headless Chromium viewport simulation, not physical mobile devices or a real-user study.
