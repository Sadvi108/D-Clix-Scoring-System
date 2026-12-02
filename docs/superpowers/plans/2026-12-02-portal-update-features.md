# Portal update features (Dec 2026) Implementation Plan

**Goal:** Bring the app in line with the reworked web portal (`web_app/`, split into screens): deduction taps and undos, maintenance mode, sign-in that follows the competition day, released seat, PIN switched off or reissued, separate No-show and Withdraw.

**Source:** backend note of 2 Dec and `web_app/assets/webapp/livescore` (`core/api.js`, `core/poll.js`, `core/app.js`, `screens/judge.js`, `screens/ops_live.js`). API spec unchanged (1.3.4).

**Rules:** test first where the logic is pure (`src/live`); `npm test`, `npx tsc --noEmit`, `npx expo lint` green; commit to main; push only with the owner's OK. No release unless the owner says so.

---

### Task 1: Deduction taps and undos (judge)
- `src/live/sheetCalc.ts`: `Local` gains optional `taps`, `undos` (count per key) and `noTaps` (earlier taps unknown).
- `src/live/judgeLocal.ts`: `tap` adds 1 to `ded` and `taps`; `undo` (only when `ded > 0`) takes 1 off `ded` and adds 1 to `undos`. `payload` sends `taps` and `undos` with each entry unless `noTaps`. `restore` copies `taps`/`undos` from the server draft; `noTaps` when the draft has deductions but no tap counts.
- `src/api/types.ts`: `ScoreEntry` gains optional `taps`, `undos`.
- Tests in `src/live/judgeLocal.test.ts`.

### Task 2: Deduction taps table (operator, chief, History)
- `src/api/types.ts`: `ReviewJudge.taps?: { rows: { code; label; value; counted; taps; undos }[]; totalCounted; totalTaps; totalUndos; correctedAfter?; mismatch? } | null`.
- `src/live/tapsView.ts` (new, pure): lines per form and athlete, per referee one line per deduction, a total when there are several, "Not recorded" when a referee has no tap record, notes "Corrected after sending" / "Please check".
- Console: a "Deduction taps" panel with Show/Hide under the judge board when any referee has taps. History game detail: same table.

### Task 3: Separate No-show and Withdraw (cut-off)
- `src/live/consoleView.ts`: `noshow` only ON_MAT and no form DONE; `withdraw` ON_MAT, or started and no referee has sent for the open form.
- `src/features/console/panels.tsx` + `sheets.tsx`: two buttons, each asks for a required reason; Withdraw is the danger action.

### Task 4: Lost ring: new competition day or released seat
- `src/live/ringState.ts`: pass the reply's `date` to `onNoRing(date)`.
- `src/live/session.ts`: `refreshProfile()` re-reads `GET /me`.
- `src/live/index.ts`: on no ring, re-read the profile; if the server still has this person on a ring (operator/chief, or judge with a seat) keep going; otherwise go to the ring choice with "New competition day (date)" when the date changed, else "Your seat was freed".

### Task 5: Maintenance mode
- `src/live/maintenance.ts` (new): store `{ on, note }`; `MAINTENANCE` from any call turns it on; while on, ask `GET /meta` every 10 s and turn it off when `maintenance` is false; also checked once at start-up. The sign-in is kept.
- The API client reports `MAINTENANCE` errors to it; the poller does not count them as auth errors.
- Root layout: full-screen "Maintenance" overlay with the organiser's note.

### Task 6: PIN switched off or reissued
- Already handled: `AUTH_REQUIRED` / `TOKEN_EXPIRED` / `RESEATED` sign the tablet out with the server's message. Check live once the backend switches a PIN off.

### Task 7: Check and commit
- Full test, typecheck, lint; iPad check of the console and judge screens on UAT (or the dev previews if no games are loaded); commit per task.
