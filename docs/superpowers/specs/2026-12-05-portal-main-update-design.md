# Portal update (web_app_main, Dec 2026) — design

Source: `web_app_main/` from the portal developer, compared with the previous `web_app/` and the app.
Server: every endpoint below answers on UAT (AUTH_REQUIRED without sign-in); OpenAPI still 1.3.4, so shapes come from the portal code. Wording comes from `/texts/en` (keys `wl_*`, `j_*`).

## Scope (14 items)

| # | Feature | Server | App area |
|---|---|---|---|
| 1 | Hold / Unhold / Unhold all; Held list with No-show and Withdraw; unheld game plays after the current one | `POST /games/{id}/hold {reason}`, `/unhold {}` (`outcome: QUEUED` = after current), `/no-show`, `/withdraw`; ring state `held[] {gameId, gameNo, label, cat, reason, pending}`, `next[].scheduled` | console queue, ActionSheet |
| 2 | Category colour bar on queue rows; alert when the next game is another category | `current` category = `state.category`; `next[].cat {name, ageGroup, gender, round}` | console queue |
| 3 | Seat tiles: real device state, ready count, ask before Start when a seat is not ready | `seats[].status`, `ageSec`, `unsent` | consoleView seats, Start |
| 4 | Clock buttons: stopped → no Pause/Stop; clock DONE → Stop only; Restart / Perform again only while a form runs | `clock.state` | consoleView actions, More actions |
| 5 | Enter typed scores for a seat (maximum stays as last resort) | `POST /games/{id}/enter-for-seat {formNo, seat, scores:[{corner, accuracy, presentation}], reason}` | seat sheet |
| 6 | Change forms: cut-off game (ring setting `formOverride`), whole round (chief) | `GET/PUT /games/{id}/forms`, `GET/PUT /rounds/{id}/forms` → `{forms:[{formNo, formId, name, locked}], available, editable, canAddRemove}`; `state.round.id`; `current.formChanged` | forms sheet |
| 7 | Form results: acc/pres averages under the total; HIGH/LOW tag on dropped figures; legend | review `athletes[].accAverage/presAverage`, `judges[].accExcluded/presExcluded` | console board |
| 8 | Chief: rounds waiting to confirm — alert + count on the Results tab | `state.pending {count, rounds:[{name}]}` | console, ChiefShell |
| 9 | TV link: short address + QR code | `POST /ring/short-link {key, lang, mode}` → `{code, url}` | TV sheet |
| 10 | Results: rounds grouped by state with medals; medal per row; refresh every 5 s; no "no cut" line on the last round | `rounds[].state` (AWAITING, ONGOING, UPCOMING, COMPLETED), `rounds[].medals[{medal, name}]`, `rows[].medal`, `isLast` | chief/rounds |
| 11 | History: category, reason; chief undoes a withdraw / no-show (cut-off) | `games[].cat`, `games[].reason`; `POST /games/{id}/undo {reason, ring, confirmed}` → `plays: AFTER_CURRENT` | chief/history |
| 12 | Day end tab (chief): checklist per ring and round, medal list shared as text | `GET /day/report` | new chief tab |
| 13 | Ring picker refreshes every 4 s while shown | `GET /rings` | rings.tsx |
| 14 | Venue board ranking shows accuracy / presentation (tie-break) | `ranking.rows[].acc/pres` | boardScreen, BoardBody |

Left out (web only): tab memory across page reloads, small-TV shrink of the multi-ring board, stub screen.

## Approach
- Pure view logic in `src/live/` with node tests (consoleView, new `heldView`/`dayView`/`roundsView` helpers); screens stay thin.
- QR code: `qrcode` npm package (pure JS) builds the matrix; drawn with plain Views (no native module, works in Expo Go).
- Medal list: React Native `Share` (text) instead of printing.
- All new fields optional in types; screens hide what the server does not send.

## Risk
Ring-state shapes come from the portal code; they are checked live once working PINs are back.
