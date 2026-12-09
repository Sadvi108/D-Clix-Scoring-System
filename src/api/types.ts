// Server shapes of the D-Clix Scoring System API (OpenAPI 1.3.4). Where the document only says
// "object", the fields follow how the web app (live.php) reads them. Scores are strings with
// fixed decimals: the server calculates all official figures.

export type Role = 'JUDGE' | 'OPERATOR' | 'CHIEF';
export type Corner = 'SOLO' | 'BLUE' | 'RED';
export type DisplayMode = 'AUTO' | 'CALLUP' | 'LIVECLOCK' | 'RESULT';
export type Stage =
  | 'QUEUED' | 'ON_MAT' | 'SCORING_OPEN' | 'JUDGES_SENT' | 'WITH_CHIEF' | 'RELEASED'
  | 'WITHDRAWN' | 'NO_SHOW' | 'DISQUALIFIED' | (string & {});

export interface ApiErrorBody { code: string; message: string; params?: Record<string, unknown> }
export interface Envelope<T> { ok: boolean; data?: T; error?: ApiErrorBody; serverTime?: string }

export interface Meta {
  apiVersion: string;
  maintenance: boolean;
  maintenanceNote?: string | null;
  update: 'NONE' | 'SOFT' | 'FORCE' | (string & {});
  minVersion: string;
  latestVersion: string;
  storeUrl: string | null;
  platform: string;
}

export interface Language { code: string; name: string; native: string; isDefault: boolean }
export interface Languages { version: number; languages: Language[] }
export interface Texts { lang: string; version: number; changed: boolean; texts?: Record<string, string> }

export interface Profile {
  officialId: number;
  name: string;
  role: Role;
  tournament: { id: number; name: string };
  ring: string | null;
  date: string;
  seat: number | null;
  language: string;
}

export interface DeviceInfo { id: string; label: string; platform: 'web' | 'android' | 'ios'; appVersion: string }
export interface LoginBody { pin: string; device: DeviceInfo; lang: string; confirmReplace?: boolean }
export interface LoginData { token: string; expiresAt: string; profile: Profile }

export interface RingSeat { seat: number; used: boolean; taken: boolean; mine: boolean }
export interface RingRow { ring: string; panelSize: number; operatorTaken: boolean; seats: RingSeat[] }
export interface Rings { date: string; role: Role; rings: RingRow[] }

export interface Athlete {
  corner: Corner; entryId: number; name: string; team?: string; logo?: string | null; members?: string[];
  /** A restart, re-perform or rematch gives a new performance (portal Dec 2026): new sheet values, new send. */
  performanceId?: number | null;
  /** Out of the current form (withdrawn, disqualified): nothing to score for this athlete. */
  out?: boolean;
}
export interface GameForm { formNo: number; name: string; status?: string }
export interface ClockBreak { kind: string; remainingMs: number | null }
/** Which part a judge scores now when the server splits the form (portal Dec 2026). */
export type ScorePhase = 'ACCURACY' | 'PRESENTATION';
/** The operator's time check after Stop: how the form time compares with the limits. */
export interface TimeCheck {
  result: 'OVER' | 'UNDER' | 'OK' | 'NO_TIME' | (string & {});
  elapsedSec: number;
  overAfterSec?: number | null;
  underBelowSec?: number | null;
  plannedSec?: number | null;
  allowanceSec?: number | null;
  /** APPLY or WAIVE once the operator has decided. */
  decision?: string | null;
  /** The operator still has to decide. */
  pending: boolean;
  penalty?: { code: string; label: string; value: string } | null;
}
export interface Clock {
  state: 'READY' | 'RUNNING' | 'PAUSED' | 'STOPPED' | 'BREAK' | (string & {});
  running: boolean;
  remainingMs: number | null;
  elapsedMs: number;
  break?: ClockBreak | null;
  plannedSec?: number | null;
  /** Seconds allowed on top of the form time before it counts as over (portal Dec 2026). */
  allowanceSec?: number | null;
  /** planned + allowance: over this many whole seconds the form is too long. */
  overAfterSec?: number | null;
  /** Under this many whole seconds the form is too short. */
  underBelowSec?: number | null;
  timeUp?: boolean;
}
/** One athlete's figures as the ring state carries them (seat drafts and sent scores). */
export interface FigureLine { corner: Corner; accuracy: string | null; presentation: string | null; total?: string | null }
/** What a judge has tapped: count per deduction key, value per item. */
export interface ScoreEntry {
  corner: Corner;
  deductions: Record<string, number>;
  items: Record<string, number>;
  /** Every press of a deduction key and of its undo (portal Dec 2026). Left out when not known. */
  taps?: Record<string, number>;
  undos?: Record<string, number>;
}

export interface Current {
  gameId: string;
  gameNo: number | string;
  method: 'APP' | 'OTHER';
  readOnly?: boolean;
  kind: 'PK' | 'CUTOFF';
  /** Freestyle (technical parts scored one by one). */
  free?: boolean;
  stage: Stage;
  scoringOpen: boolean;
  waiting?: 'OPERATOR_START' | 'PAUSED' | 'STOPPED' | null;
  operatorStart?: boolean;
  tie?: 'NONE' | 'OPEN' | 'RESOLVED' | (string & {});
  athletes: Athlete[];
  forms: GameForm[];
  formNo: number | null;
  clock: Clock | null;
  /** The part being scored; the other part is locked for judges. */
  phase?: ScorePhase | null;
  /** Set after Stop, until the operator has decided. */
  timeCheck?: TimeCheck | null;
  /** Judge only. */
  my?: { sent: boolean; locked?: boolean; draft?: ScoreEntry[]; /** Corners this judge has already sent. */ sentCorners?: Corner[] };
  /** Operator and chief only. */
  submissions?: { sent: number; total: number };
  bout?: { roundName?: string };
  /** This cut-off game performs other forms than its round (portal Dec 2026). */
  formChanged?: boolean;
}

export interface SeatState {
  seat: number;
  online: boolean;
  status?: 'EMPTY' | 'WAITING' | 'DRAFT' | 'SENT' | 'OFFLINE';
  unsent?: number;
  /** Seconds since the device was last heard (offline seats). */
  ageSec?: number | null;
  device?: string | null;
  /** A judge holds this seat (portal Dec 2026); older servers leave it out. */
  hasJudge?: boolean;
  draft?: FigureLine[];
  scores?: FigureLine[];
}

export interface QueueGame {
  gameId: string;
  gameNo: number | string;
  label: string;
  stage?: Stage;
  kind?: 'PK' | 'CUTOFF';
  roundName?: string;
  outcome?: string;
  winner?: Corner | null;
  athletes?: Athlete[];
  /** Category of the game (portal Dec 2026): same name + age group + gender = same colour. */
  cat?: GameCat | null;
  /** Scheduled games cannot be held. */
  scheduled?: boolean;
}
export interface GameCat { name?: string | null; ageGroup?: string | null; gender?: string | null; round?: string | null }
/** A game on hold in this ring; `pending` = unheld while a game is scored, plays right after it. */
export interface HeldGame { gameId: string; gameNo: number | string; label: string; cat?: GameCat | null; reason?: string | null; pending?: boolean }
/** Chief: rounds waiting for the chief to confirm who goes through. */
export interface PendingConfirm { count: number; rounds: { id?: number; name: string }[] }

export interface RingState {
  changed: boolean;
  version: number;
  sport?: string;
  tournament?: { id: number; name: string };
  ring: string | null;
  date?: string;
  round?: { id?: number; name: string } | null;
  category?: { name: string; ageGroup?: string; gender?: string } | null;
  settings?: { swapCorners?: boolean; formOverride?: boolean };
  display?: { mode: DisplayMode };
  role?: Role;
  seat?: number | null;
  seats?: SeatState[];
  current?: Current | null;
  queue?: QueueGame[];
  previous?: QueueGame[];
  next?: QueueGame[];
  held?: HeldGame[];
  pending?: PendingConfirm | null;
  /** Every category of the ring with its games and how many are left (portal Dec 2026). */
  plan?: PlanItem[];
}
/** One category of the ring plan. */
export interface PlanItem { cat: GameCat | null; kind: 'PK' | 'CUTOFF' | (string & {}); first: number | string; last: number | string; left: number; total: number }

export interface SheetKey { code: string; label: string; value: number; target?: 'ACCURACY' | 'PRESENTATION' | 'TOTAL' }
export interface SheetItem { code: string; label: string; hint?: string; min: number; max: number; step: number }
export interface SheetFirstSection { code?: string; label: string; max: number; keys: SheetKey[]; items?: SheetItem[] }
export interface SheetPresSection { code?: string; label: string; items: SheetItem[] }
export interface Sheet {
  sheetCode: string;
  formNo: number;
  formName: string;
  total: { max?: number; decimals?: number };
  sections: [SheetFirstSection, SheetPresSection];
}

export interface SendScoresBody {
  clientRequestId: string;
  formNo: number;
  offline?: boolean;
  clientTime?: string;
  scores: ScoreEntry[];
}
export interface Receipt {
  receipt: { id: string; receivedAt: string; seat: number; revision: number };
  totals: unknown[];
  locked: boolean;
  duplicate: boolean;
}

// Console (operator and chief) types, shaped from UAT 2026-11-26.
export interface ReviewJudge {
  seat: number;
  parts: { code: string; value: string }[];
  penalty: string;
  total: string;
  counted: boolean;
  accCounted?: boolean;
  presCounted?: boolean;
  excluded: 'HIGH' | 'LOW' | null;
  /** Which way a dropped accuracy / presentation figure went (the total still counts). */
  accExcluded?: 'HIGH' | 'LOW' | null;
  presExcluded?: 'HIGH' | 'LOW' | null;
  revision: number;
  offline: boolean;
  receivedAt: string;
  /** What the referee tapped and undid per deduction (portal Dec 2026); null when not recorded. */
  taps?: ReviewTaps | null;
}
export interface ReviewTapRow { code?: string; label: string; value: number | string; counted: number; taps: number; undos: number }
export interface ReviewTaps {
  rows: ReviewTapRow[];
  totalCounted: number;
  totalTaps: number;
  totalUndos: number;
  /** Changed by the chief after the referee sent. */
  correctedAfter?: boolean;
  /** Taps minus undos do not match the counted deductions. */
  mismatch?: boolean;
}
export interface ReviewAthlete {
  corner: Corner;
  name: string;
  team?: string;
  status: string;
  attempt: number;
  penalties: unknown[];
  provisional: string | null;
  accAverage?: string | number | null;
  presAverage?: string | number | null;
  judges: ReviewJudge[];
}
export interface ReviewForm { formNo: number; name: string; free?: boolean; athletes: ReviewAthlete[] }
export interface ReviewPkAthlete { corner: Corner; total: string | null; accuracy: string | null; presentation: string | null; rank?: number | null }
export interface ReviewPk { suggested: 'BLUE' | 'RED' | 'TIE' | 'NONE'; declareMode?: string | null; declared?: boolean; athletes: ReviewPkAthlete[] }
export interface ReviewTie {
  state: 'NONE' | 'OPEN' | 'RESOLVED' | (string & {});
  athletes?: { entryId: number; name: string; team?: string; rank: number | null; total: string | null }[];
  forms?: { formNo: number; name?: string }[];
}
export interface Review {
  gameId: string;
  gameNo?: number;
  stage: Stage;
  kind: 'PK' | 'CUTOFF';
  pk: ReviewPk | null;
  tie: ReviewTie;
  forms: ReviewForm[];
  result: unknown[];
}

export interface OptionsPenalty { penaltyId: number; code?: string; label: string; value: string; reason?: string | null }
export interface OptionsPerformance {
  performanceId: number;
  entryId: number;
  corner: Corner;
  name: string;
  formNo: number;
  formName: string;
  status: string;
  attempt: number;
  ruleSetId: number;
  restartsUsed: number;
  penalties: OptionsPenalty[];
}
export interface PenaltyType { code: string; label: string; value: string; appliedBy: 'OPERATOR' | 'CHIEF'; requireReason: boolean; max: number | null }
export interface RestartRule { restartAllowed: boolean; maxRestarts: number | null; restartPenalty: string | null; disqualifyAt: number | null; disqualifyMode?: string }
export interface GameOptions {
  gameId: string;
  stage: Stage;
  kind: 'PK' | 'CUTOFF';
  formNo: number | null;
  performances: OptionsPerformance[];
  penaltyTypes: Record<string, PenaltyType[]>;
  rules: Record<string, RestartRule>;
}
export interface GameForms {
  gameId?: string;
  /** `formId` and `locked` per form since Dec 2026. */
  forms: { formNo: number; name: string; formId?: number; locked?: boolean }[];
  available: { formId: number; code?: string; name: string }[];
  locked?: boolean;
  /** Dec 2026: the forms may still be changed; `canAddRemove` (round forms) forms may be added or removed. */
  editable?: boolean;
  canAddRemove?: boolean;
  changedOnTheDay?: unknown;
}
export interface ShortLink { code: string; url: string }
export interface DayRing { ring: string; toPlay: number; held: number; inProgress: number; ties: number; seats: number; cancelled?: number }
export interface DayMedal { category?: string | null; eventType?: string | null; ageGroup?: string | null; gender?: string | null; Gold?: { name: string; team?: string | null }[]; Silver?: { name: string; team?: string | null }[]; Bronze?: { name: string; team?: string | null }[] }
export interface DayReport { date?: string; rings: DayRing[]; rounds: { awaiting?: string[]; ties?: string[]; ongoing?: string[]; noMedal?: string[] }; medals: DayMedal[] }
export interface ActionResult { outcome?: string; stage?: Stage; gameId?: string; version?: number; winner?: Corner; message?: string; penaltyId?: number;
  /** The part and time check after the action, when it changed them. */
  current?: { phase?: ScorePhase | null; timeCheck?: TimeCheck | null } | null }
export interface DisplayLink { ring: string; displayKey?: string; key?: string }

// ---- Chief: all rings, history, rounds, results (Plan 4) ----
export interface OverviewGame {
  gameId: string;
  gameNo: number | string;
  method?: string;
  kind: 'PK' | 'CUTOFF';
  roundName?: string | null;
  label: string;
  athletes: Athlete[];
  stage: Stage;
  formNo: number | null;
  tie: string | null;
  clock: Clock | null;
  seats: { sent: number; total: number | null };
}
export interface OverviewRing {
  ring: string;
  version?: number;
  gamesTotal: number;
  gamesDone: number;
  gamesLeft: number;
  operatorOnline: boolean;
  operatorSignedIn: boolean;
  judgesSignedIn: number;
  judgesOnline: number;
  current: OverviewGame | null;
}
export interface RingsOverview { date: string; rings: OverviewRing[] }

export type GameOutcome = 'RELEASED' | 'WITHDRAWN' | 'NO_SHOW' | 'DISQUALIFIED' | (string & {});
export interface HistoryAthlete extends Athlete { result?: { total: string | null; rank: number | null } | null }
export interface HistoryGame {
  gameId: string;
  gameNo: number | string;
  ring?: string;
  kind: 'PK' | 'CUTOFF';
  outcome: GameOutcome;
  winner?: Corner | null;
  label: string;
  roundName?: string | null;
  stopped?: boolean;
  finishedAt?: string | null;
  athletes?: HistoryAthlete[];
  cat?: GameCat | null;
  /** Reason given for a withdraw, no-show or stop. */
  reason?: string | null;
  /** Why the operator stopped the game (portal Dec 2026). */
  stopReason?: string | null;
  /** The stopped athlete gets no score and no rank. */
  stopNoScore?: boolean;
}
export interface HistoryList { ring: string; date: string; rings: string[]; total: number; games: HistoryGame[] }
export interface AuditItem { action: string; reason: string | null; at: string; winner?: string | null; seat?: number | null; by?: string | null }
export interface HistoryDetail { game: HistoryGame | null; review: Review | null; audit: AuditItem[] }

export interface CutoffRound {
  roundId: number;
  code: string;
  seq: number;
  category: string;
  ageGroup?: string | null;
  gender?: string | null;
  eventType?: string | null;
  status: string;
  qualifyCount: number | null;
  athletes: number;
  scored: number;
  decided: boolean;
  byFlight?: boolean;
  /** Dec 2026: AWAITING (chief to confirm), ONGOING, UPCOMING, COMPLETED. */
  state?: 'AWAITING' | 'ONGOING' | 'UPCOMING' | 'COMPLETED' | (string & {});
  medals?: { medal: string; name: string }[];
}
export interface PkGameRow { gameId: string; gameNo: number | string; ring?: string; roundName?: string | null; label: string; winner?: string | null; loser?: string | null }
export interface PkCategory { category: string; ageGroup?: string | null; gender?: string | null; eventType?: string | null; games: PkGameRow[]; /** PK games of the category still to play. */ toPlay?: number }
export interface RoundsList { date: string; rounds: CutoffRound[]; pk?: PkCategory[] }

export interface ResultRow {
  entryId: number;
  name: string;
  team?: string | null;
  rank: number | null;
  total: string | null;
  accuracy: string | null;
  presentation: string | null;
  status: string;
  tie: boolean;
  scored: boolean;
  qualified: boolean | null;
  inCut: boolean;
  /** Flight of the athlete when the round runs in flights. */
  flightNo?: number | null;
  /** Rematch ordered to settle a tie: still to perform, or its score. */
  rematch?: { pending: boolean; total: string | null; allJudgeTotal: string | null } | null;
  medal?: 'Gold' | 'Silver' | 'Bronze' | (string & {}) | null;
}
export interface RoundResults {
  roundId: number;
  code: string;
  category?: string | null;
  ageGroup?: string | null;
  gender?: string | null;
  eventType?: string | null;
  free?: boolean;
  qualifyCount: number | null;
  complete: boolean;
  tieAtCut: boolean;
  confirmed: boolean;
  canConfirm: boolean;
  rows: ResultRow[];
  /** The round runs in flights: the best of each flight qualify. */
  byFlight?: boolean;
  /** The chief may order a rematch to settle a tie, on one of these forms. */
  canRematch?: boolean;
  forms?: { formNo: number; name?: string | null }[];
  /** Last round of the category: no cut line. */
  isLast?: boolean;
}
export interface QualifyResult { outcome: string; qualified: number; results: RoundResults | null }

// ---- Public display feed (no sign-in) ----
/** The server sends the category as an object; older samples had a plain line. */
export interface DisplayCategory { event?: string | null; name: string; ageGroup?: string | null; gender?: string | null }
export interface DisplayGame {
  gameId?: string;
  gameNo: number | string;
  kind?: 'PK' | 'CUTOFF';
  label?: string | null;
  roundName?: string | null;
  category?: string | DisplayCategory | null;
  formNo?: number | null;
  formName?: string | null;
  forms?: { formNo: number; name: string; sent?: boolean }[];
  formCount?: number;
  athletes?: Athlete[];
  clock?: Clock | null;
  stage?: Stage;
  waiting?: string | null;
  /** Figures of the forms already public (PK boards). */
  scores?: DisplayFormScores[];
  released?: DisplayReleased | null;
  winner?: Corner | null;
  tie?: string | null;
}
/** One referee's figures on the venue board (struck out when not counted). */
export interface DisplayJudge { seat: number; acc?: string | null; pres?: string | null; total?: string | null; counted?: boolean; accCounted?: boolean; presCounted?: boolean }
export interface DisplayFormAthlete { corner?: Corner; name: string; team?: string | null; average?: string | null; penalty?: string | null; judges: DisplayJudge[] }
/** The public figures of one form: every referee of every athlete. */
export interface DisplayFormScores { formNo: number; name?: string | null; free?: boolean; athletes: DisplayFormAthlete[] }
/** A form just released (AUTO mode shows its result for a while); `agoMs` = how long ago. */
export interface DisplayReleased extends DisplayFormScores { agoMs?: number | null }
export interface DisplayOutcome { gameNo: number | string; outcome: string; winner?: Corner | null; category?: string | DisplayCategory | null; athletes?: { corner?: Corner; name: string }[]; agoMs?: number | null }
export interface DisplayRankRow { rank: number | null; name: string; team?: string | null; total?: string | null; acc?: string | null; pres?: string | null; qualified?: boolean; status?: string | null; latest?: boolean; gap?: boolean }
export interface DisplayRanking { gameNo?: number | string; status: 'PROGRESS' | 'FINAL' | 'TIE' | (string & {}); roundName?: string | null; category?: string | DisplayCategory | null; done: number; total: number; rows: DisplayRankRow[]; agoMs?: number | null }
export interface DisplayResultAthlete { corner: Corner; name: string; team?: string | null; total?: string | null; final?: string | null; accuracy?: string | null; presentation?: string | null; rank?: number | null }
export interface DisplayResult {
  gameId?: string; gameNo?: number | string; label?: string | null; kind?: 'PK' | 'CUTOFF'; winner?: Corner | null;
  category?: string | DisplayCategory | null; roundName?: string | null; athletes?: DisplayResultAthlete[];
  forms?: DisplayFormScores[];
  agoMs?: number | null;
}
export interface DisplayFeed {
  ring: string;
  mode: DisplayMode;
  current: DisplayGame | null;
  next: { gameId?: string; gameNo: number | string; label?: string | null; athletes?: Athlete[] } | null;
  lastResult: DisplayResult | null;
  tournament?: string | null;
  swapCorners?: boolean;
  lastOutcome?: DisplayOutcome | null;
  ranking?: DisplayRanking | null;
}
