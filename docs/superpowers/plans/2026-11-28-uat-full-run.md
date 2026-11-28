# UAT full run Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline: this run drives the live UAT server, the iPad simulator and the Android emulator, so it is not split across subagents). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Play every game of the 26 Nov UAT schedule (call sheets rings A–C, bout charts ring D) with the real badge PINs, check the app at the risky moments, fix what breaks, then report.

**Architecture:** The app on the iPad simulator plays one role at a time; `scratchpad/run.py` plays the other roles through the API (one token per badge tag). Pure logic fixes go test-first in `src/live`. Spec: `docs/superpowers/specs/2026-11-28-uat-full-run-design.md`.

**Tech Stack:** Expo app (Metro on 8081, Expo Go on the iPad Pro 11-inch simulator `C1AC9D80-…`), Android emulator `dclix_api35`, Python 3 for the run script, `npm test` / `npx tsc --noEmit` / `npx expo lint`.

**Rules:** PINs are read from `/Users/sadvi/Scoring badges.pdf` at run time and passed on the command line; never written to files or commits. No "Claude" in code or commits, no Co-Authored-By trailer. Commit to main; push only with the owner's OK. v1.2.1 only on the owner's go.

---

### Task 1: Judge screen follows the sheet of the current form

**Files:**
- Modify: `src/live/judgeView.ts` (the `mode` line in `buildJudgeView`)
- Test: `src/live/judgeView.test.ts`

- [ ] **Step 1: Failing test** (append to `src/live/judgeView.test.ts`)

```ts
test('mode follows the sheet of the current form, not the game-wide free flag', () => {
  // Freestyle first, then a Recognized form in the same cut-off game (call sheet ring A).
  const mixed: Current = { ...freestyleCurrent, formNo: 2, forms: [{ formNo: 1, name: 'Freestyle Poomsae' }, { formNo: 2, name: 'Form 3' }] };
  assert.equal(buildJudgeView(input(mixed, { sheet: { ...recognizedSheet, formNo: 2 } })).mode, 'cutoff');
  // Recognized first, then Freestyle (ring B): free flag off, the sheet has items.
  const reversed: Current = { ...cutoffCurrent, free: false, formNo: 2 };
  assert.equal(buildJudgeView(input(reversed, { sheet: { ...freestyleSheet, formNo: 2 } })).mode, 'freestyle');
  // A sheet of another form (still loading the new one) does not decide; the free flag does.
  assert.equal(buildJudgeView(input(mixed, { sheet: { ...recognizedSheet, formNo: 1 } })).mode, 'freestyle');
  assert.equal(buildJudgeView(input(mixed, { sheet: null })).mode, 'freestyle');
});
```

- [ ] **Step 2:** `npm test 2>&1 | grep -A4 "mode follows"` → FAIL (first assert gets `freestyle`).

- [ ] **Step 3: Implement** — in `buildJudgeView` replace the `mode` computation with:

```ts
  // The sheet of the current form decides (a cut-off game can mix Freestyle and Recognized forms);
  // the game's `free` flag only stands in until that sheet has loaded.
  const formNow = cur?.formNo ?? 1;
  const sheetNow = i.sheet && i.sheet.formNo === formNow ? i.sheet : null;
  const isFree = sheetNow ? (sheetNow.sections[0]?.items?.length ?? 0) > 0 : !!cur?.free;
  const mode: JudgeMode = !st ? 'loading' : !cur ? 'standby' : cur.method === 'OTHER' ? 'other'
    : isFree ? 'freestyle' : cur.kind === 'PK' ? 'pk' : 'cutoff';
```

If `formNo` is then declared twice in the function, reuse `formNow` for the later `formNo` constant (`const formNo = formNow;`).

- [ ] **Step 4:** `npm test && npx tsc --noEmit && npx expo lint` → all green (existing mode test still passes: its sheets have `formNo: 1` and the fixtures' `formNo` is 1).

- [ ] **Step 5: Commit** — `git commit -am "fix(judge): screen follows the sheet of the current form"`

---

### Task 2: Run script

**Files:** Create `scratchpad/run.py` (outside the repo; PINs only via arguments).

- [ ] **Step 1: Write the script** with these commands, built on the request code of `scratchpad/api.py` (same base URL, headers, PUT override, token per tag in `scratchpad/live/<tag>.tok`, every reply saved as JSON):
  - `login TAG PIN` — `POST /auth/login` with `confirmReplace: true` and a device `{id: "run-TAG", label: "UAT run TAG", platform: "web", appVersion: "run-1"}`.
  - `claim TAG RING [SEAT]`, `release TAG`, `logout TAG`.
  - `state TAG` — `GET /ring/state` summary: game no., label, kind, stage, formNo/forms, clock state, seats, `next[:4]`, category.
  - `send TAG GAMEID FORMNO` — `GET /games/{id}/sheet?formNo=` then `POST /games/{id}/scores` with a valid full score: every item set to its max minus one step, no deductions; one `ScoreEntry` per athlete corner from the ring state; new `clientRequestId` (uuid4).
  - `op TAG ACTION GAMEID [JSON]` — POST `/games/{id}/{action}` (start, pause, resume, stop, release, declare, walkover, tie) adding `confirmed: true` and a `reason` ("UAT run") where the API needs them.
  - `play TAG_OP GAMEID` — for a cut-off game: for each form, `start` with `formNo`, `send` from J1–J3 tags, `release`; for PK: `start`, sends, `declare` the suggested winner from `GET /games/{id}/review` (`BLUE` when tied or none).
- [ ] **Step 2:** `python3 -I run.py state op` after `login`/`claim` prints Ring A game 1. No commit (scratchpad).

---

### Task 3: Android PIN check

- [ ] Prebuild is current (plugin from e0b0e97). Build `assembleRelease` (arm64, armv7, x86_64) if `android/app/build/outputs/apk/release/app-release.apk` is older than e0b0e97.
- [ ] Boot `dclix_api35`, disable the system root "Sectigo Public Server Authentication Root R46" (Settings › Trusted credentials), install the APK, sign in with the REF 3 badge PIN. Expect the ring choice screen. Screenshot.
- [ ] Sign out (frees the badge), `adb emu kill`.

---

### Task 4: Ring A (cut-off, Freestyle then "Form 3"; category switch at game 7)

- [ ] Script: login `op` (OPERATOR) and `j2`, `j3` (REF 2, REF 3); claim A for op, seats 2 and 3.
- [ ] Game 1 already has 3 sent scores for form 1 (26 Nov): `op release g-1` for form 1 if the stage is JUDGES_SENT/WITH_CHIEF.
- [ ] iPad: sign in as REF 1, Ring A seat 1. Script: `op start g-1 {"formNo":2}`. App check: judge screen for form 2 is the Recognized screen ("Form 3": −0.3/−0.1 keys + presentation), header F2/2, locked before start, unlocked after. Send from the app; `send j2`, `send j3`; `op release`. Screenshots at each step.
- [ ] Games 2–6: `play op g-N`.
- [ ] iPad: sign out REF 1; sign in OPERATOR (script logs `op` out first), claim Ring A. Game 7: console header shows the Lelaki category; start form 1 (Freestyle) in the app; judges J1–J3 via script (`j1` = REF 1 tag); board fills; release; form 2 same; release. Screenshots.
- [ ] Games 8–13: script (`op` re-login after the app signs out).
- [ ] Any defect: fix (Task 1 style: test first where pure), commit, re-check.

### Task 5: Ring B (reversed: "Form 3" then Freestyle)

- [ ] iPad as REF 1 on Ring B seat 1; script op on B, j2/j3 seats 2–3. Game 1: form 1 shows the Recognized screen; form 2 shows the Freestyle screen. Send both from the app.
- [ ] Games 2–7: script.

### Task 6: Ring C (chief view, final results)

- [ ] iPad as CHIEF; script op on C, j1–j3. Games 1–3 by script while the chief console on Ring C shows tiles, board, release.
- [ ] After game 3: chief pages — All rings (C done), History C (3 rows, game detail with referee figures and audit), Rounds › Junior Lelaki Final results (ranks, no cut line). Screenshots.

### Task 7: Ring D (PK brackets) and TV board

- [ ] iPad as REF 1 on Ring D seat 1; script op on D, j2/j3. Game 1 (QF): PK judge screen (Blue/Red), send; script sends; `op declare` the suggestion. Check queue/next for game 2 shows seed 1 vs the game 1 winner.
- [ ] Games 2–6 by script; at each, `state` shows both corners filled from earlier winners; record anything missing.
- [ ] Chief: History D shows winners; game detail of a PK game shows referee figures.
- [ ] TV: as CHIEF claim D, `POST /ring/display-link`, open `/scoreboard?key=` on the iPad; capture `GET /display/{key}`; if its shape differs from `src/live/__fixtures__/chief.ts` `displayLive`, update the fixture, `displayView.ts` and its test (test first), commit.

### Task 8: Clean up and report

- [ ] Release every seat, log out every tag, delete `scratchpad/live/*.tok`.
- [ ] `npm test && npx tsc --noEmit && npx expo lint`.
- [ ] Report to the owner: per ring what worked, fixes (commits), server-side asks (R46 cross-cert, anything found). Ask for push and v1.2.1 go.
