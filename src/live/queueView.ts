// Ring queue extras from the portal (Dec 2026): category colour per game, an alert when the next game is
// another category, games on hold (and those unheld that play right after the current one), the chief's
// rounds waiting for confirmation, and what a referee seat really is doing.
import type { GameCat, HeldGame, PendingConfirm, QueueGame, RingState, Role, SeatState } from '../api/types';
import { fill, type TextFn } from './textFn';

export interface CatTag { key: string; text: string; color: string }

/** Same category + age group + gender = same key and colour (portal `catOf` / `catColor`). */
export function catOf(o: GameCat | null | undefined, idx?: CatIndex): CatTag | null {
  if (!o) return null;
  const parts = [o.name, o.ageGroup, o.gender];
  const key = parts.map((x) => x ?? '').join('|');
  return { key, text: parts.filter(Boolean).join(' · '), color: catColor(key, idx) };
}

/** Clearly different colours, none red or blue (those are the athletes' corners). The 9th category repeats the set. */
export const CAT_COLORS = ['#2f9e5f', '#f28c28', '#8e5bd0', '#19a7a7', '#d6489b', '#9bb31c', '#a56b3b', '#6b7a8c'];
/** First-seen order of the categories of one ring state: key -> index into CAT_COLORS. */
export type CatIndex = Map<string, number>;

/**
 * A category takes the next colour in the order it is first seen (portal `catColor`), so categories side by side
 * never share one. With an index the colour is that order; without one (history lists have no ring plan) the
 * colour comes from the key, the same every time.
 */
export function catColor(key: string, idx?: CatIndex): string {
  if (idx) {
    let i = idx.get(key);
    if (i === undefined) { i = idx.size; idx.set(key, i); }
    return CAT_COLORS[i % CAT_COLORS.length];
  }
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 360;
  return CAT_COLORS[h % CAT_COLORS.length];
}

export interface NextRow {
  gameId: string;
  gameNo: string;
  label: string;
  sub: string;
  cat: CatTag | null;
  /** First game of another category: a gap above it. */
  newCat: boolean;
  /** Unheld while a game is scored: plays right after it. */
  pending: boolean;
  /** A coming cut-off game that may be put on hold. */
  canHold: boolean;
}
export interface HeldRow { gameId: string; gameNo: string; label: string; sub: string; cat: CatTag | null; reason: string | null; pending: boolean }

export interface QueueExtras {
  /** Category of the game on the mat. */
  nowCat: CatTag | null;
  next: NextRow[];
  held: HeldRow[];
  catAlert: string | null;
  /** Chief only: rounds waiting for confirmation. */
  pending: { count: number; text: string } | null;
  /** Every category of the ring with its games left; only when the ring has more than one. */
  plan: PlanCard | null;
}
export type PlanTone = 'ok' | 'warn' | 'idle';
export interface PlanRow { key: string; cat: string; color: string; sub: string; left: number; now: boolean; tag: { label: string; tone: PlanTone } }
export interface PlanCard { title: string; rows: PlanRow[] }

const kindName = (k?: string) => (k === 'PK' ? 'PK' : k === 'CUTOFF' ? 'Cut-off' : '');
const join = (xs: (string | null | undefined)[]) => xs.filter(Boolean).join(' · ');

export function buildQueueExtras(st: RingState | null, role: Role, opts: { canHold: boolean; t?: TextFn }): QueueExtras {
  const t = opts.t ?? fill;
  // The colour order is built here from this ring state (plan first, then the mat, the queue and held games)
  // instead of a global: the same state always gives the same colours, and a plan that lists every category of
  // the ring (also the finished ones) keeps them steady from one poll to the next.
  const idx: CatIndex = new Map();
  const c = st?.category;
  const held = st?.held ?? [];
  const nx = st?.next ?? (st?.queue ?? []).filter((g) => g.gameId !== st?.current?.gameId);
  for (const p of st?.plan ?? []) catOf(p.cat, idx);
  const nowCat = c ? catOf({ name: c.name, ageGroup: c.ageGroup, gender: c.gender }, idx) : null;
  for (const h of held) catOf(h.cat, idx);
  for (const g of nx) catOf(g.cat, idx);
  let prev = nowCat?.key ?? null;
  const pendRows: NextRow[] = held.filter((h) => h.pending).map((h) => heldAsNext(h, idx));
  const rows: NextRow[] = nx.map((g: QueueGame) => {
    const cat = catOf(g.cat, idx);
    const newCat = !!cat && prev !== null && cat.key !== prev;
    if (cat) prev = cat.key;
    return {
      gameId: g.gameId,
      gameNo: String(g.gameNo),
      label: g.label,
      sub: join([cat?.text, kindName(g.kind), g.roundName]),
      cat,
      newCat,
      pending: false,
      canHold: opts.canHold && g.kind === 'CUTOFF' && !g.scheduled && !!g.gameId,
    };
  });
  let catAlert: string | null = null;
  const n0 = nx[0] ? catOf(nx[0].cat, idx) : null;
  if (st?.current && nowCat && n0 && n0.key !== nowCat.key) {
    catAlert = `Next game ${nx[0].gameNo} is another category: ${n0.text}. Finish every game of this round (and any held game) first.`;
  }
  return {
    nowCat,
    next: [...pendRows, ...rows],
    held: held.map((h) => {
      const cat = catOf(h.cat, idx);
      return { gameId: h.gameId, gameNo: String(h.gameNo), label: h.label, sub: join([cat?.text, h.cat?.round]), cat, reason: h.reason ?? null, pending: !!h.pending };
    }),
    catAlert,
    pending: pendingLine(role === 'CHIEF' ? st?.pending : null),
    plan: planCard(st?.plan, nowCat, idx, t),
  };
}

/** The ring plan card (portal: shown when the ring has more than one category). */
export function planCard(plan: RingState['plan'], nowCat: CatTag | null, idx: CatIndex, t: TextFn = fill): PlanCard | null {
  if (!plan || plan.length < 2) return null;
  return {
    title: t('wl_plan_title', 'This ring by category'),
    rows: plan.map((p) => {
      const cat = catOf(p.cat, idx);
      const now = !!cat && !!nowCat && cat.key === nowCat.key;
      const tag = p.left === 0 ? { label: t('wl_plan_done', 'Done'), tone: 'ok' as const } : now ? { label: t('wl_now', 'Now'), tone: 'warn' as const } : { label: t('stage_QUEUED', 'Queued'), tone: 'idle' as const };
      return {
        key: cat?.key ?? `${p.kind}|${p.first}`, cat: cat?.text ?? '', color: cat?.color ?? '#6b7a8c', left: p.left, now, tag,
        sub: [kindName(p.kind), t('wl_plan_games', 'games {a}-{b}', { a: p.first, b: p.last }), t('wl_plan_left', '{n} of {t} left', { n: p.left, t: p.total })].join(' · '),
      };
    }),
  };
}

function heldAsNext(h: HeldGame, idx: CatIndex): NextRow {
  const cat = catOf(h.cat, idx);
  return { gameId: h.gameId, gameNo: String(h.gameNo), label: h.label, sub: join([cat?.text, h.cat?.round]), cat, newCat: false, pending: true, canHold: false };
}

export function pendingLine(p: PendingConfirm | null | undefined): { count: number; text: string } | null {
  if (!p || !p.count) return null;
  return { count: p.count, text: `Waiting for you: confirm who goes through (${p.count}): ${p.rounds.map((r) => r.name).join('; ')}. Tap to open Results.` };
}

/** What a referee tile says: the real state of the device (portal `seatText`). */
export function seatText(s: Pick<SeatState, 'status' | 'ageSec' | 'unsent' | 'online'>, stage: string): string {
  const st = s.status ?? (s.online ? 'WAITING' : 'OFFLINE');
  let t: string;
  if (st === 'SENT') t = 'Sent';
  else if (st === 'EMPTY') t = 'Not signed in';
  else if (st === 'OFFLINE') t = s.ageSec != null ? `Offline · ${s.ageSec >= 120 ? `${Math.round(s.ageSec / 60)} min` : `${s.ageSec} s`} ago` : 'Offline';
  else if (st === 'DRAFT') t = 'Scoring…';
  else if (stage === 'ON_MAT') t = 'Ready';
  else if (stage === 'SCORING_OPEN') t = 'Ready · no entry yet';
  else t = 'Not sent yet';
  return s.unsent ? `${t} (${s.unsent} unsent)` : t;
}

/** Signed in and online: the seat can score. */
export function seatReady(s: Pick<SeatState, 'status' | 'online'>): boolean {
  const st = s.status ?? (s.online ? 'WAITING' : 'OFFLINE');
  return st === 'SENT' || st === 'DRAFT' || st === 'WAITING';
}
