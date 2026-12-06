# Huddle checks

`npm test` runs `tests/run.js`: eighteen checks against the pages in PREVIEW mode (made-up polls built into
huddle.js), so nothing real is read, saved or sent. The GitHub-limit check opens the staff page as it runs live, with a
stand-in sign-in and relay inside the test browser, so it too reads and saves nothing real. GitHub runs them on every upload
(`.github/workflows/checks.yml`) and publishes the site only when they all pass.

| Check | What it catches |
|---|---|
| Every script parses | A typo that would stop a page loading |
| No tokens, keys or passwords | A secret pasted into this public repository |
| Storage keys namespaced, no localStorage.clear() | Breaking another tool's browser storage on the shared site |
| Built pages match their sources | Editing index.html or poll.html directly instead of the .src files, or forgetting `python3 build.py` |
| No pill-shaped buttons or tags | Jonna's design rule: squared-off corners only |
| Every page opens (light and dark) | A page that throws an error in either theme |
| System Health shows how full the saved files are | The Storage line: the polls and answers files measured against 70% of the save relay's 1 MB limit (CN-288) |
| Make a poll ... make the invite | The organizer's whole round: new poll, email draft, typed-in answer, pick a time, .ics |
| Archive and removed answers come back | Archive and Bring Back work |
| Delete removes a poll after asking | Delete warns first and the poll is gone |
| Answering works on a phone | The answer page: times load, three answers, send, the edit link is remembered, no sideways scroll |
| Incomplete link | The plain message when a link is cut short |
| Search | The rail search finds polls and people |
| Accessibility scan | axe-core (WCAG 2.1 A and AA) scans every staff page, the poll panel, the email dialog and the answer page (phone and desktop, before and after sending), light and dark, for missing labels or names, low contrast and keyboard problems; any one fails the run and says where (CN-242) |
| Back button | The browser's Back goes to the last page (Help too), Forward goes again, an open poll panel closes first, and closing it with X leaves no extra step. Serves `/assets/back.js` from the live copy (or `MISMO_BACK=<file>`) |
| GitHub's hourly limit (staff page) | A save that gets a 429 is kept in the browser with a quiet "Kept here; saves at …" line that never names GitHub, nothing pops up, System Health shows the pause as a Warning with since when and what fixes it (CN-120), nothing is read during the pause, and the same save goes after it (CN-117) |
| GitHub's hourly limit (answer page) | An answer that gets a 429 stays on the page and is sent by itself after the pause |

To run them on your own machine: `npm install` (Playwright and axe-core), `npx playwright install chromium`, `npm test`.
Run one check: `node tests/run.js search`.

**Date-proof (CN-288).** No check assumes today's date, month or year; sample dates are built from the run's own clock.
`TEST_NOW=<date> npm test` runs every check as if it were that moment, in Node and in the test browser (Playwright's
clock). Run it at a month-end and at Dec 31 before uploading anything that touches dates, for example
`TEST_NOW=2027-01-31T23:30:00Z npm test` and `TEST_NOW=2026-12-31T23:30:00Z npm test`. The first such run (Dec 6, 2026)
found two real contrast problems in the New Poll week grid (past days, and today in dark mode) that only showed late in a
week; both were fixed.

The relay's own tests for Huddle's answer routes are in `_internal/relay-request-12/test-huddle.mjs`
(run beside the relay in initiative-hub `_dev/aws/`).
