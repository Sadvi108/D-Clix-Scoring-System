# UAT full run against the call sheets and bout charts

Date: 2026-11-28 · Status: approved by the owner

## Goal

Before releasing v1.2.1, play every game the organiser scheduled on UAT for 26 Nov, end to end,
with the real badge PINs, and fix what breaks in the app. Check the app closely where these
sheets differ from what was tested so far.

Source documents (in the `Poomsae app` folder, not in the repo):

| Ring | Format | Category | Games | Forms |
| --- | --- | --- | --- | --- |
| A | Cut-off | Cadet Wanita (6) then Cadet Lelaki (7) | 1–6, 7–13 | F1 Freestyle Poomsae, F2 "Form 3" |
| B | Cut-off | Junior Wanita (7) | 1–7 | F1 "Form 3", F2 Freestyle Poomsae |
| C | Cut-off | Junior Lelaki (3) | 1–3 | F1 Freestyle Poomsae, F2 "Form 3" |
| D | PK, mixed pairs | Cadet bracket: QF 1, SF 2 and 3, Final 5 (seeds 1, 3, 2 have byes). Junior bracket: SF 4, Final 6 (byes) | 1–6 | per game |

## Decisions (owner)

- Full run on UAT; UAT is free for this (no other testers on rings A–D).
- Approach: the app on the iPad simulator plays one role at a time; a script plays the other
  roles through the API (as on the first test day); every game is played; the app is checked
  closely at the risky moments listed below.
- Releasing Ring A game 1 (our 26 Nov test scores) is part of the run.
- Final actions (start, release, declare, walkover, tie, stop) are allowed on UAT for this run.
- v1.2.1 is built and released only after the owner says go.

## Run

0. **Android PIN check.** Install the APK with the R46 trust fix (commit e0b0e97) on the Android
   emulator with the system R46 root disabled (like Android 13 and older) and sign in with a real
   badge PIN. Expect the role screen, not "No connection".
1. **Ring A.** Game 1: app = REF 1 (judge), script = operator, J2, J3; both forms (Freestyle,
   then "Form 3"). Games 2–6: script only. Game 7 (category switch to Lelaki): app = operator.
   Games 8–13: script only.
2. **Ring B.** Game 1: app = judge (reversed form order: "Form 3" then Freestyle). Games 2–7:
   script only.
3. **Ring C.** Games 1–3: app = chief (console, then History, game detail, Results).
4. **Ring D.** Game 1 (QF): app = judge, then declare. Games 2, 3, 5: check the winner of an
   earlier game appears as the opponent. Game 4 (Junior SF between Cadet games): queue position
   and labels. Game 6 (Junior final): app = operator.
5. **TV board.** Create one TV link on Ring D, open it on the iPad board, capture one
   `GET /display/{key}` reply and update the display fixture, view and tests if it differs.

The script reuses `scratchpad/api.py` (one token per badge tag, responses saved as JSON). PINs
are read from the badge PDF at run time and never written to files or commits.

## Checks at each risky moment

- **Judge:** the screen matches the current form (Freestyle items vs Recognized keys), deduction
  keys and targets, locked until start, locked when paused, send and receipt.
- **Console:** game number, category line (changes at Ring A game 7), athletes, form label and
  count (F1/2, F2/2), referee tiles, judge board with dropped high/low, release (cut-off),
  declare / walkover / tie (PK), queue with unknown opponents.
- **Chief pages:** All rings counts, History rows and game detail (real referee figures and
  audit), Results ranks for each final (no cut line).
- **TV board:** game, clock and result views.
- Every reply whose shape differs from our fixtures is saved as a fixture; code and tests follow.

## Known change before the run

The judge screen mode is decided from `cur.free || sheet has items`. If `free` is game-wide,
form 2 ("Form 3") of a Freestyle-first game would show the Freestyle screen. The mode will follow
the sheet of the current form (items present → Freestyle; otherwise PK or cut-off by kind), and
use `cur.free` only while the sheet is not loaded yet. Covered by a `judgeView` test.

## Fix rule

Fix each bug as it is found; add a test where the logic is pure (`src/live`, `src/api`); keep
`npm test`, `npx tsc --noEmit` and `npx expo lint` green; commit to main. Push only with the
owner's OK.

## Output

- A short report for the owner and the backend developer: what worked, what was fixed, what the
  server should change (including the certificate chain: send the cross-signed R46).
- Then, on the owner's go, build and publish v1.2.1 (includes the PIN fix).

## Out of scope

Changing anything on the server; new features beyond what the run shows is broken.
