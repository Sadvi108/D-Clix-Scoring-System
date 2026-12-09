# Portal 3 (web_app_main3): two-phase scoring, count-up timer, time check — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the judge and operator screens follow the portal update of 9 Dec 2026 exactly: the form timer counts up; while it runs judges enter accuracy / technical only; Stop locks those and opens presentation and Submit; Stop checks the time and the operator applies or waives the over / under time penalty; an accidental Stop can be continued; a judge submits once and everything stays locked until the next game; every label comes from the server texts (English and Malay).

**Architecture:** Pure view builders (`src/live/clock.ts`, `judgeView.ts`, `consoleView.ts`) take a `t(key, fallback, params)` text function and the new server fields (`current.phase`, `current.timeCheck`, clock `plannedSec / allowanceSec / overAfterSec`). Screens only read the view. The judge model refuses taps of a locked section. The console reuses its `ask` sheet (now with a second-button label) for the Stop → time-warning → reason chain.

**Tech Stack:** Expo SDK 58, React Native, TypeScript, Expo Router; tests `npm test` (tsx --test), `npx tsc --noEmit`, `npx expo lint`.

**Reference:** portal source `../web_app_main3/assets/webapp/livescore/` (screens/judge.js, screens/ops_live.js, core/clock.js, screens/display.js); diff against the previous portal in the session scratchpad `portal3.diff`. Server texts: `GET https://www.maclubsystem.com/Competitionuat/api/v1/texts/en` (and `/texts/ms`) → `data.texts`. API: `.../api/v1/openapi.json` (v1.3.4).

**Rules for every task:** commit to `main`; commit messages in plain project words, **no Co-Authored-By trailer and no mention of Claude/AI anywhere**; never put PINs in files. Use only text keys that exist on the server (check the `texts/en` dictionary); the English fallback is the current app text or the server English text.

---

## Server contract (from openapi v1.3.4)

- `current.phase`: `'ACCURACY' | 'PRESENTATION' | null`. ACCURACY while the timer runs (presentation locked, accuracy / technical editable); PRESENTATION after Stop (accuracy / technical locked, presentation and Submit open). A score send is accepted only in PRESENTATION (409 CLOCK_NOT_STOPPED before). No phase = old behaviour (nothing blocked by phase).
- After Stop, `stage` stays `SCORING_OPEN`, `scoringOpen` stays true, `clock.state` = `STOPPED`.
- `current.clock`: counts UP. `elapsedMs`, `running`, `plannedSec`, `allowanceSec`, `overAfterSec` (= planned + allowance), `underBelowSec`. `remainingMs` is no longer used.
- `POST /games/{id}/stop` body `{ confirmed: true }` (no reason). Response `data.current.timeCheck`: `{ result: 'OVER'|'UNDER'|'OK'|'NO_TIME', elapsedSec, overAfterSec, underBelowSec, plannedSec, allowanceSec, decision, pending, penalty: { code, label, value } }`. `pending` true for OVER / UNDER until answered. Release / declare refused (409) while pending.
- `POST /games/{id}/time-decision` body `{ decision: 'APPLY' }` or `{ decision: 'WAIVE', reason }`.
- `POST /games/{id}/continue` body `{ confirmed: true }`: clock runs on, phase back to ACCURACY, time result cleared, a time penalty of that Stop voided. Refused once any referee has sent.
- `current.timeCheck` is also in the ring state (operator / chief).

---

## Task 1: Types, endpoints, count-up clock

**Files:** `src/api/types.ts`, `src/api/endpoints.ts`, `src/live/clock.ts`, `src/live/clock.test.ts`, every caller of `clockView` / `api.stop` (grep).

- [ ] Types:
```ts
export type ScorePhase = 'ACCURACY' | 'PRESENTATION';
export interface TimeCheck {
  result: 'OVER' | 'UNDER' | 'OK' | 'NO_TIME' | (string & {});
  elapsedSec: number;
  overAfterSec?: number | null;
  underBelowSec?: number | null;
  plannedSec?: number | null;
  allowanceSec?: number | null;
  decision?: string | null;
  pending: boolean;
  penalty?: { code: string; label: string; value: string } | null;
}
// Clock: add allowanceSec?, overAfterSec?, underBelowSec? (number | null)
// Current: add phase?: ScorePhase | null; timeCheck?: TimeCheck | null
// ActionResult: add current?: { phase?: ScorePhase | null; timeCheck?: TimeCheck | null } | null
```
- [ ] Endpoints: `stop(gameId)` sends `{ confirmed: true }` only; add `continueClock(gameId)` → `POST /games/{id}/continue` `{ confirmed: true }`; add `timeDecision(gameId, decision: 'APPLY' | 'WAIVE', reason?: string)` → `POST /games/{id}/time-decision` `{ decision }` plus `reason` when given. Fix the caller in `Console.tsx` to compile (Task 4 rewrites that flow).
- [ ] Clock (portal `core/clock.js`). Export `type TextFn = (key: string, fallback: string, params?: Record<string, string | number>) => string` and a default English `fill` from `clock.ts` (or a small shared `src/live/textFn.ts`) so view builders share one signature. Add `fmtUp(ms)`: whole seconds already passed (floor), never negative, `m:ss`. `clockView(c, sinceMs, t = fill)` returns `{ text, running, over, label, limit }`:
  - break: unchanged countdown with `fmt`; label `t(kind === 'BETWEEN_GAMES' ? 'wl_break_games' : 'wl_break', 'Break')`; limit `''`.
  - otherwise `elapsed = elapsedMs + (running ? sinceMs : 0)`; `base = t('wl_clk_' + state, EN[state] ?? '')` with EN = READY Ready, RUNNING Running, PAUSED Paused, STOPPED Stopped (other states: `''`).
  - `plannedSec == null`: text `fmtUp(elapsed)`, over false, label `` `${base} (${t('wl_count_up', 'count up')})` ``, limit `''`.
  - else `over = overAfterSec != null && Math.floor(elapsed / 1000) > overAfterSec`; `limit = t('wl_clk_form', 'Form time {t}', { t: fmtUp(plannedSec * 1000) }) + (allowanceSec ? ' · ' + t('wl_clk_allow', '+{a} s allowance', { a: allowanceSec }) : '')`; label `over && state === 'RUNNING' ? t('wl_time_up', 'Time up') : base`; text `fmtUp(elapsed)`.
  - Show `limit` under the clock label wherever the clock label is drawn (judge `src/ui/match.tsx` clock, console clock, board clock if it uses clockView) — small muted text, one line, must not overflow at 360 dp landscape.
- [ ] Tests first (clock.test.ts, replace the countdown tests): count-up text with/without running; floor (65 400 ms → `1:05`); over only when floor(elapsed) > overAfterSec (70 s not over, 71 s over); `Time up` only while RUNNING; limit text with and without allowance; `t` keys used (pass a fake `t` that returns `[key]`); break unchanged.
- [ ] `npm test`, `npx tsc --noEmit`, `npx expo lint` clean. Commit `feat: count-up form timer with form time and allowance (portal Dec 2026)`.

## Task 2: Judge view and model — phases, one submit, texts

**Files:** `src/live/judgeView.ts`, `src/live/judgeView.test.ts`, `src/features/judge/model.ts`, `src/features/judge/model.test.ts`, `src/features/judge/useJudgeLive.ts`.

- [ ] `JudgeViewInput` gets `t?: TextFn` and `sentLatch?: boolean` (this tablet's send for this game + form + attempt went through earlier).
- [ ] Phase / lock rules (portal `screens/judge.js` `secBlocked`, `buildSend`):
```ts
const phase = cur?.phase ?? null;
const stoppedClosed = stopped && !phase;           // old servers: Stop closed scoring; with phases Stop opens presentation
const open = !!cur?.scoringOpen && !paused && !stoppedClosed && !serverLocked;
const sent = !!cur?.my?.sent || !!i.sentLatch || (ev?.kind === 'sent' && i.lastEventAt >= i.stateAt);
const locked = !cur || mode === 'other' || !open || sent || i.queued;   // unchanged meaning
const accLocked = locked || phase === 'PRESENTATION';   // deduction keys, their undo, Freestyle technical items
const presLocked = locked || phase === 'ACCURACY';      // presentation items
```
  Add `phase`, `accLocked`, `presLocked` to `JudgeView`. Key `can[code]` is also false when `accLocked`.
- [ ] `JudgeSendState` gets `'afterStop'`: order `sent > sending > failed > (!open: paused | waiting) > afterStop (phase === 'ACCURACY') > incomplete | ready`. Submit only in `ready`/`failed` (model `canSend` unchanged), so ACCURACY never submits.
- [ ] Notices via `t` (keys exist on the server; check exact English there): other method; sent → `wl_sent_wait`; queued online/offline (keep current text, use a key only if one exists); offline; server locked; paused → `wl_paused`; stopped with no phase → `wl_stopped`; `!scoringOpen` → `stage === 'ON_MAT' ? 'wl_wait_start' : 'wl_not_open'`; else when open and phase → `wl_phase_acc` / `wl_phase_pres` (icon `clock` / `check`). Clock via `clockView(cur?.clock, i.sinceRecvMs, t)`.
- [ ] Model: `act(sd, section, fn)` refuses when `view.locked`, side closed, or the section is locked (`section 0 → view.accLocked`, `section 1 → view.presLocked`). `tap`, `undo`, `askUndo` are section 0 (re-check on the confirmed answer through `latest()` as now). `setItems(sd, items)`: keep only codes whose section is open (section 0 = `sheet.sections[0].items`, section 1 = `sheet.sections[1].items`; unknown codes dropped); nothing left → no call.
- [ ] One submit (boss report: presentation selectable after submit): in `useJudgeLive` keep a ref `Set` of `${gameId}|${formNo}|${attemptKey(cur)}` added when a `sent` event for the current job arrives or `cur.my.sent` is true; pass `sentLatch` = set has the current key. A new game, form or performance (restart / re-perform / rematch) gives a new key, so it unlocks only then. Find and state in the report the path that let presentation be picked after submit (check: `sent` dropping when the next state arrives before the server marks `my.sent`; a ScoreGrid left open; the USB keypad; `closed` sides in PK).
- [ ] Tests first: judgeView — ACCURACY: `accLocked` false, `presLocked` true, sendState `afterStop` even with all items set, notice `wl_phase_acc`; PRESENTATION + STOPPED clock: open, `accLocked` true, `presLocked` false, sendState `ready` when complete, can[] all false; no phase + STOPPED: locked (old behaviour); `sentLatch` true with `my.sent` false → sent, locked, both section locks true; paused → `wl_paused`. model — tap refused in PRESENTATION, allowed in ACCURACY; setItems in ACCURACY drops presentation codes and keeps technical; in PRESENTATION keeps presentation only; nothing after sent.
- [ ] Checks clean. Commit `feat: judge scores accuracy while the timer runs, presentation after Stop; one submit per form`.

## Task 3: Judge screens follow the phase

**Files:** `src/features/judge/ScoringPK.tsx`, `ScoringCutoff.tsx`, `ScoringFreestyle.tsx`, `ConfirmSend.tsx`, `Standby.tsx`, `src/ui/scoring.tsx` (Send bar), `src/ui/match.tsx` (clock limit line), `src/app/dev/judge-preview.tsx`.

- [ ] Deduction pads: `disabled={view.accLocked || !can[code]}`, undo `undoDisabled={view.accLocked || closed}`. Presentation chips: `disabled={view.presLocked || closed}`. Freestyle technical chips: `accLocked`. A locked section is dimmed (opacity ~0.35) like the portal `lock-acc` / `lock-pres`.
- [ ] ScoreGrid: open only the open section's page(s) — Freestyle in ACCURACY: technical page only; PRESENTATION: presentation page only; no phase: both. Close an open grid (and the confirm sheet) as soon as its section locks or the view locks (`useEffect` on `accLocked/presLocked/locked`).
- [ ] USB keypad handlers: ignore deduction keys when `accLocked`, item entry when `presLocked`, send unless `sendState` is `ready`/`failed`.
- [ ] Send bar: `afterStop` → Submit disabled, message `t('wl_submit_after_stop', ...)`. Button and message texts from keys `wl_submit`, `wl_submitting`, `wl_sent_btn`, `wl_sub_done`, `wl_sent_wait`, `wl_set_all_n` `{n}`, `wl_sub_fail`, `wl_sub_retry` (check each exists; fallback = current English).
- [ ] Dev judge preview: add a phase chip row (none / acc / pres) feeding `current.phase` (and STOPPED clock for pres) plus a `plannedSec 90, allowanceSec 10` clock so the limit line shows.
- [ ] Simulator (iPhone 17, Expo Go `exp://127.0.0.1:8081/--/dev/judge-preview`): PK, cut-off, Freestyle × acc / pres / sent — screenshots show the right parts dimmed and Submit state. Checks clean. Commit `feat: judge screens lock accuracy or presentation by phase`.

## Task 4: Operator console — Stop, time check, Continue

**Files:** `src/live/consoleView.ts`, `src/live/consoleView.test.ts`, `src/features/console/Console.tsx`, `ActionSheet.tsx`, `sheets.tsx` (Ask type), `src/app/dev/console-preview.tsx`.

- [ ] `ConsoleAction` gets `'timewarn' | 'contgame'`. `ConsoleViewInput` gets `t?`. Actions (portal `buildCtrl`):
```ts
const tc = cur.timeCheck ?? null, tcPending = !!tc?.pending, noneSent = !((cur.submissions?.sent ?? 0) > 0);
if (cur.stage === 'ON_MAT' && !stopped) start
else if (started && clock PAUSED) resume, stop
else if (started && stopped) { if (tcPending) timewarn; if (noneSent) contgame }
else if (started && clock DONE) {}                 // all sent: nothing to stop
else if (started) pause, stop
if (pk && allSent && !tcPending) declare           // no longer on "stopped" alone
if (allSent && tcPending) timewarn
if (!pk && allSent && !tcPending && cur.tie !== 'OPEN') release
```
  `stoppedNote: string | null` = `t('wl_stopped_note', 'Timer stopped at {t}. Judges now give the presentation score.', { t: fmtUp(clock.elapsedMs) })` when started && stopped. All action labels via `t` (`wl_resume`, `wl_pause`, `wl_stop_game`, `wl_time_answer`, `wl_continue_clock`, `wl_release_result`, `wl_walkover`, start label key the portal uses, …; check each exists). Clock via `clockView(..., t)`.
- [ ] `Ask` gets `noLabel?: string` and `no?: () => void`; `ActionSheet` second button shows `noLabel ?? t('cancel','Cancel')` and calls `no ?? onClose`; reason placeholder from `t('reason', 'Reason')` (+ required marker).
- [ ] Console flows (portal `stopgame`, `timeWarning`, `contgame`), all via `ask` and `run`:
  - Stop: ask `wl_stop_q` / `wl_stop_text` / ok `wl_stop_game`, danger, no reason → `run(..., () => api.stop(id), (res) => …)`: if `res.current.timeCheck.result === 'OK'` notice `wl_tw_ok {t}` else `wl_game_stopped`; if `pending`, open `timeWarning(tc)` after the notice. Remove the old `stopping` state / separate stop sheet.
  - `timeWarning(tc)`: over = result OVER; v = penalty?.value ?? ''; title `wl_tw_over_q`/`wl_tw_under_q`; text `wl_tw_over_text`/`wl_tw_under_text` with `{t: fmtUp(elapsedSec*1000), l: fmtUp((over ? overAfterSec : underBelowSec)*1000), f: fmtUp(plannedSec*1000), a: allowanceSec ?? 0, v}`; ok `wl_tw_yes {v}`, noLabel `wl_tw_no`, danger. Yes → `api.timeDecision(id,'APPLY')`, notice `wl_tw_applied`. No (or closing) → ask `wl_tw_noq` / `wl_tw_notext`, ok `wl_tw_save`, noLabel `wl_tw_back`, reason required → `api.timeDecision(id,'WAIVE',reason)`, notice `wl_tw_waived`; Back / close → `timeWarning(tc)` again.
  - `timewarn` button: `timeWarning(cur.timeCheck)` when pending. `contgame`: ask `wl_cont_q` / `wl_cont_text` / ok `wl_continue_clock` → `api.continueClock(id)`, notice `wl_cont_done`.
  - Buttons: `timewarn` warning style, `contgame` secondary; the stopped note shows the `stoppedNote` text.
- [ ] Tests first (consoleView): running → pause+stop; stopped, pending, none sent → timewarn + contgame, no release/declare; stopped, one sent → no contgame; DONE → no stop; cut-off allSent + pending → timewarn, no release; allSent not pending → release; PK allSent pending → no declare; stoppedNote text with elapsed.
- [ ] Console preview gets fixtures for stopped+pending OVER and stopped OK. Simulator check of Stop → over-time dialog → No → reason → Back loop. Checks clean. Commit `feat: operator Stop checks the time, over/under penalty question, Continue timer`.

## Task 5: Texts from the server on judge and operator screens

**Files:** judge screens and shared UI (`src/features/judge/*`, `src/ui/scoring.tsx`, `src/ui/match.tsx`, `src/ui/scoreGrid.tsx`), operator (`src/features/console/*`, `src/live/consoleView.ts`, `src/live/queueView.ts`, `src/live/tapsView.ts`), `src/app/operator.tsx`, `src/app/referee.tsx`.

- [ ] Every user-visible English string on these screens goes through `texts.t(key, englishFallback, params)` (components re-render on language change through `useTexts()`; pure builders get `t` as input). Map each string to the server key the portal uses for the same text (search `texts/en` values and the portal `screens/*.js` / `*.php` `data-t` attributes). A string with no server key keeps its English text and is listed in the report (do not invent keys).
- [ ] Test: a fake `t` returning `[key]` passed to consoleView/judgeView shows keys in labels/notices (no English left in those builders).
- [ ] Simulator: switch language to Malay on sign-in, open judge and console previews, screenshot. Checks clean. Commit `feat: judge and operator screens use the server texts (English and Malay)`.

## Task 6: Other portal Dec-9 changes

**Files:** `src/live/boardScreen.ts` (+test), `src/live/chiefView.ts` (+test), `src/live/queueView.ts` (+test), `src/live/tapsView.ts` (+test), `src/features/console/sheets.tsx` (penalty), results/history screens.

- [ ] Board (`display.js`): clock counts up via `fmtUp`, red when floor(elapsed) > overAfterSec; STOPPED status `wl_game_stopped`; a penalty is taken off the shown total (`max(0, acc + pres − penalty)`) and named under the title (`wl_d_penalty {v}`, not twice); ranking status STOPPED → `wl_d_stopped`.
- [ ] History (`ops_history.js`): a stopped + RELEASED game is tagged `wl_hist_stopped_tag` (warn tone); sub line adds `: stopReason`; detail reason line `wl_hist_stopped` / `wl_hist_stopped_nr` (+ `wl_hist_stopped_ns` when `stopNoScore`); athletes with no result in a stopped game show `—` and `wl_hist_noscore`.
- [ ] Results (`ops_results.js`): PK category head adds `wl_res_pk_left {n}` when `toPlay`.
- [ ] Queue colours (`ops_live.js`): fixed palette `['#2f9e5f','#f28c28','#8e5bd0','#19a7a7','#d6489b','#9bb31c','#a56b3b','#6b7a8c']`, a category takes the next colour in order of first appearance (seeded by `state.plan` order, then queue order); plan card from `state.plan` [{cat, kind, first, last, left, total}] when more than one: `wl_plan_title`, `wl_plan_games {a,b}`, `wl_plan_left {n,t}`, tag `wl_plan_done` / `wl_now` / `stage_QUEUED`.
- [ ] Judges' taps table: per judge a score line from `j.parts` (`ACCURACY` → `wl_tech_full` if form free else `wl_acc_full`; else `wl_pres_full`) + `wl_total_full j.total` + `(wl_high|wl_low)` when not counted; shown whenever the form has judges.
- [ ] Penalty sheet: types as big two-column buttons (one column under 520 dp wide); a type needing a reason shows ` *` and the reason placeholder becomes `wl_pen_reason_needed`.
- [ ] Tests for each pure builder; checks clean. Commit `feat: board, history, results, queue and penalty updates from the portal (Dec 2026)`.

## Task 7: Final review and checks

- [ ] Whole-branch review against this plan and the backend message; `npm test`, `npx tsc --noEmit`, `npx expo lint`; simulator pass of judge acc → pres → sent and operator Stop → time warning → Continue on the previews; list what still needs a live UAT run (sample games and PINs from the user).
