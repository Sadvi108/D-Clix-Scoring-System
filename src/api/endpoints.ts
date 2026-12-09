// One function per API endpoint.
import type { Request } from './client';
import type {
  ActionResult, DayReport, DeviceInfo, DisplayFeed, DisplayLink, DisplayMode, GameForms, GameOptions, HistoryDetail, HistoryList, Languages,
  LoginData, Meta, Profile, QualifyResult, Receipt, Review, RingState, Rings, RingsOverview, RoundResults, RoundsList, ScoreEntry,
  SendScoresBody, Sheet, ShortLink, Texts,
} from './types';

const id = (gameId: string) => encodeURIComponent(gameId);

export function makeEndpoints(req: Request) {
  return {
    meta: (platform: DeviceInfo['platform'], version: string) =>
      req<Meta>('GET', `/meta?platform=${platform}&version=${encodeURIComponent(version)}`),
    languages: () => req<Languages>('GET', '/languages'),
    texts: (lang: string, version?: number) =>
      req<Texts>('GET', `/texts/${encodeURIComponent(lang)}${version != null ? `?version=${version}` : ''}`),

    login: (body: { pin: string; device: DeviceInfo; lang: string; confirmReplace?: boolean }) =>
      req<LoginData>('POST', '/auth/login', body),
    logout: () => req<unknown>('POST', '/auth/logout', {}),
    me: () => req<Profile>('GET', '/me'),

    rings: () => req<Rings>('GET', '/rings'),
    claimSeat: (ring: string, seat?: number) =>
      req<{ ring: string; seat: number | null; role: string }>('POST', '/seat/claim', seat == null ? { ring } : { ring, seat }),
    releaseSeat: (target?: { ring: string; seat: number; reason?: string }) =>
      req<{ released: boolean }>('POST', '/seat/release', target ?? {}),

    ringState: (since: number | null, unsent: number) =>
      req<RingState>('GET', `/ring/state?since=${since ?? ''}&unsent=${unsent}`),

    sheet: (gameId: string, formNo?: number | null) =>
      req<Sheet>('GET', `/games/${id(gameId)}/sheet${formNo ? `?formNo=${formNo}` : ''}`),
    saveDraft: (gameId: string, formNo: number, scores: ScoreEntry[]) =>
      req<{ saved: boolean; savedAt: string }>('PUT', `/games/${id(gameId)}/draft`, { formNo, scores }),
    sendScores: (gameId: string, body: SendScoresBody) =>
      req<Receipt>('POST', `/games/${id(gameId)}/scores`, body),

    start: (gameId: string, formNo?: number) => req<ActionResult>('POST', `/games/${id(gameId)}/start`, formNo ? { formNo } : {}),
    pause: (gameId: string, reason?: string) => req<ActionResult>('POST', `/games/${id(gameId)}/pause`, reason ? { reason } : {}),
    resume: (gameId: string, reason?: string) => req<ActionResult>('POST', `/games/${id(gameId)}/resume`, reason ? { reason } : {}),
    stop: (gameId: string) => req<ActionResult>('POST', `/games/${id(gameId)}/stop`, { confirmed: true }),
    /** Back to the form after a stop (portal Dec 2026). */
    continueClock: (gameId: string) => req<ActionResult>('POST', `/games/${id(gameId)}/continue`, { confirmed: true }),
    /** Apply or waive the time penalty after the stop. */
    timeDecision: (gameId: string, decision: 'APPLY' | 'WAIVE', reason?: string) =>
      req<ActionResult>('POST', `/games/${id(gameId)}/time-decision`, reason ? { decision, reason } : { decision }),
    release: (gameId: string, reason: string) => req<ActionResult>('POST', `/games/${id(gameId)}/release`, { confirmed: true, reason }),
    declare: (gameId: string, winner: 'BLUE' | 'RED', reason: string) =>
      req<ActionResult>('POST', `/games/${id(gameId)}/declare`, { winner, confirmed: true, reason }),
    walkover: (gameId: string, absent: 'BLUE' | 'RED', kind: 'NO_SHOW' | 'WITHDRAWN' | 'DISQUALIFIED', reason: string) =>
      req<ActionResult>('POST', `/games/${id(gameId)}/walkover`, { absent, kind, confirmed: true, reason }),
    tie: (gameId: string, choice: { choice: 'WINNER'; winnerEntryId: number } | { choice: 'REMATCH'; formNo: number }, reason: string) =>
      req<ActionResult>('POST', `/games/${id(gameId)}/tie`, { ...choice, confirmed: true, reason }),
    review: (gameId: string) => req<Review>('GET', `/games/${id(gameId)}/review`),
    options: (gameId: string) => req<GameOptions>('GET', `/games/${id(gameId)}/options`),
    penalty: (gameId: string, performanceId: number, type: string, reason: string) =>
      req<ActionResult>('POST', `/games/${id(gameId)}/penalty`, { performanceId, type, reason }),
    voidPenalty: (penaltyId: number, reason: string) => req<ActionResult>('POST', `/penalties/${penaltyId}/void`, { reason }),
    /** `entryId`: which athlete, in a game with two on the mat; left out for one athlete or both. */
    restart: (gameId: string, kind: 'RESTART' | 'REPERFORM', reason: string, entryId?: number) =>
      req<ActionResult>('POST', `/games/${id(gameId)}/restart`, entryId == null ? { kind, reason, confirmed: true } : { kind, reason, confirmed: true, entryId }),
    disqualify: (gameId: string, entryId: number | null, reason: string) =>
      req<ActionResult>('POST', `/games/${id(gameId)}/disqualify`, { entryId, reason, confirmed: true }),
    reinstate: (gameId: string, entryId: number | null, reason: string) =>
      req<ActionResult>('POST', `/games/${id(gameId)}/reinstate`, { entryId, reason, confirmed: true }),
    enterForSeat: (gameId: string, formNo: number, seat: number, reason: string) =>
      req<ActionResult>('POST', `/games/${id(gameId)}/enter-for-seat`, { formNo, seat, reason, useMax: true }),
    /** Type the two totals a seat's referee gave, one pair per athlete (portal Dec 2026). */
    enterTyped: (gameId: string, formNo: number, seat: number, scores: { corner: string; accuracy: number; presentation: number }[], reason: string) =>
      req<ActionResult>('POST', `/games/${id(gameId)}/enter-for-seat`, { formNo, seat, scores, reason }),
    hold: (gameId: string, reason: string) => req<ActionResult>('POST', `/games/${id(gameId)}/hold`, { reason }),
    unhold: (gameId: string) => req<ActionResult>('POST', `/games/${id(gameId)}/unhold`, {}),
    /** Chief: a withdraw / no-show was a mistake; `plays: AFTER_CURRENT` when a game is being scored. */
    undoOutcome: (gameId: string, reason: string, ring?: string) =>
      req<ActionResult & { plays?: string }>('POST', `/games/${id(gameId)}/undo`, { reason, ring, confirmed: true }),
    noShow: (gameId: string, reason: string) => req<ActionResult>('POST', `/games/${id(gameId)}/no-show`, { reason }),
    withdraw: (gameId: string, reason: string) => req<ActionResult>('POST', `/games/${id(gameId)}/withdraw`, { reason }),
    forms: (gameId: string) => req<GameForms>('GET', `/games/${id(gameId)}/forms`),
    setForms: (gameId: string, forms: number[], reason: string) => req<ActionResult>('PUT', `/games/${id(gameId)}/forms`, { forms, reason }),
    setDisplay: (mode: DisplayMode) => req<unknown>('PUT', '/ring/display', { mode }),
    displayLink: () => req<DisplayLink>('POST', '/ring/display-link', {}),
    shortLink: (key: string, lang: string, mode: string) => req<ShortLink>('POST', '/ring/short-link', { key, lang, mode }),

    overview: () => req<RingsOverview>('GET', '/rings/overview'),
    history: (o: { ring?: string; q?: string; limit?: number }) =>
      req<HistoryList>('GET', `/history?limit=${o.limit ?? 60}&q=${encodeURIComponent(o.q ?? '')}${o.ring ? `&ring=${encodeURIComponent(o.ring)}` : ''}`),
    historyGame: (gameId: string, ring?: string) =>
      req<HistoryDetail>('GET', `/history/${id(gameId)}${ring ? `?ring=${encodeURIComponent(ring)}` : ''}`),
    rounds: () => req<RoundsList>('GET', '/rounds'),
    roundResults: (roundId: number) => req<RoundResults>('GET', `/rounds/${roundId}/results`),
    roundForms: (roundId: number) => req<GameForms>('GET', `/rounds/${roundId}/forms`),
    setRoundForms: (roundId: number, forms: number[], reason: string) => req<ActionResult>('PUT', `/rounds/${roundId}/forms`, { forms, reason }),
    dayReport: () => req<DayReport>('GET', '/day/report'),
    /** Chief: settle a tie in the round's ranking — place one athlete first, or order a rematch on a form. */
    roundTie: (roundId: number, body: { choice: 'WINNER'; entryId: number; reason?: string } | { choice: 'REMATCH'; entryId: number; formNo: number; reason?: string }) =>
      req<QualifyResult>('POST', `/rounds/${roundId}/tie`, { ...body, confirmed: true }),
    qualify: (roundId: number) => req<QualifyResult>('POST', `/rounds/${roundId}/qualify`, { confirmed: true }),
    display: (key: string) => req<DisplayFeed>('GET', `/display/${encodeURIComponent(key)}`),
  };
}

export type Endpoints = ReturnType<typeof makeEndpoints>;
