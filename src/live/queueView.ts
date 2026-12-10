// Ring queue extras from the portal (Dec 2026): category colour per game, an alert when the next game is
// another category, games on hold (and those unheld that play right after the current one), the chief's
// rounds waiting for confirmation, and what a referee seat really is doing.
import type { GameCat, HeldGame, PendingConfirm, QueueGame, RingState, Role, SeatState } from '../api/types';
import { fill, type TextFn } from './textFn';

export interface CatTag { key: string; text: string; color: string }

/** Same category + age group + gender = same key and colour (portal `catOf` / `catColor`). */
export function catOf(o: GameCat | null | undefined): CatTag | null {
  if (!o) return null;
  const parts = [o.name, o.ageGroup, o.gender];
  const key = parts.map((x) => x ?? '').join('|');
  return { key, text: parts.filter(Boolean).join(' · '), color: catColor(key) };
}

/** Clearly different colours, none red or blue (those are the athletes' corners). The 9th category repeats the set. */
export const CAT_COLORS = ['#2f9e5f', '#f28c28', '#8e5bd0', '#19a7a7', '#d6489b', '#9bb31c', '#a56b3b', '#6b7a8c'];
// First-seen order of the categories (portal `S.catIdx`): key -> index into CAT_COLORS. It lives for the whole
// session, so the queue, the plan card and the History lists give a category the same colour, and a colour
// never changes once given (not even when the category leaves the queue).
const catIdx = new Map<string, number>();

/** A category takes the next palette colour the first time it is seen. */
export function catColor(key: string): string {
  let i = catIdx.get(key);
  if (i === undefined) { i = catIdx.size; catIdx.set(key, i); }
  return CAT_COLORS[i % CAT_COLORS.length];
}
/** For tests: forget which categories have been seen. */
export function resetCatColors() { catIdx.clear(); }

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

/** Game kind as the portal names it (WL.kindName). */
export const kindName = (k: string | undefined, t: TextFn = fill) => (k === 'PK' ? t('wl_head2head', 'Head to head') : k === 'CUTOFF' ? t('wl_cutoff', 'Cut-off') : '');
const join = (xs: (string | null | undefined)[]) => xs.filter(Boolean).join(' · ');

export function buildQueueExtras(st: RingState | null, role: Role, opts: { canHold: boolean; t?: TextFn }): QueueExtras {
  const t = opts.t ?? fill;
  // Seed the first-seen colour order: the plan, then the mat, the queue and held games.
  const c = st?.category;
  const held = st?.held ?? [];
  const nx = st?.next ?? (st?.queue ?? []).filter((g) => g.gameId !== st?.current?.gameId);
  for (const p of st?.plan ?? []) catOf(p.cat);
  const nowCat = c ? catOf({ name: c.name, ageGroup: c.ageGroup, gender: c.gender }) : null;
  for (const g of nx) catOf(g.cat);
  for (const h of held) catOf(h.cat);
  let prev = nowCat?.key ?? null;
  const pendRows: NextRow[] = held.filter((h) => h.pending).map((h) => heldAsNext(h));
  const rows: NextRow[] = nx.map((g: QueueGame) => {
    const cat = catOf(g.cat);
    const newCat = !!cat && prev !== null && cat.key !== prev;
    if (cat) prev = cat.key;
    return {
      gameId: g.gameId,
      gameNo: String(g.gameNo),
      label: g.label,
      sub: join([cat?.text, kindName(g.kind, t), g.roundName]),
      cat,
      newCat,
      pending: false,
      canHold: opts.canHold && g.kind === 'CUTOFF' && !g.scheduled && !!g.gameId,
    };
  });
  let catAlert: string | null = null;
  const n0 = nx[0] ? catOf(nx[0].cat) : null;
  if (st?.current && nowCat && n0 && n0.key !== nowCat.key) {
    catAlert = t('wl_cat_switch', 'Next game {n} is another category: {cat}. Finish every game of this round (and any held game) first.', { n: nx[0].gameNo, cat: n0.text });
  }
  return {
    nowCat,
    next: [...pendRows, ...rows],
    held: held.map((h) => {
      const cat = catOf(h.cat);
      return { gameId: h.gameId, gameNo: String(h.gameNo), label: h.label, sub: join([cat?.text, h.cat?.round]), cat, reason: h.reason ?? null, pending: !!h.pending };
    }),
    catAlert,
    pending: pendingLine(role === 'CHIEF' ? st?.pending : null, t),
    plan: planCard(st?.plan, nowCat, t),
  };
}

/** The ring plan card (portal: shown when the ring has more than one category). */
export function planCard(plan: RingState['plan'], nowCat: CatTag | null, t: TextFn = fill): PlanCard | null {
  if (!plan || plan.length < 2) return null;
  return {
    title: t('wl_plan_title', 'This ring by category'),
    rows: plan.map((p) => {
      const cat = catOf(p.cat);
      const now = !!cat && !!nowCat && cat.key === nowCat.key;
      const tag = p.left === 0 ? { label: t('wl_plan_done', 'Done'), tone: 'ok' as const } : now ? { label: t('wl_now', 'Now'), tone: 'warn' as const } : { label: t('stage_QUEUED', 'Queued'), tone: 'idle' as const };
      return {
        key: cat?.key ?? `${p.kind}|${p.first}`, cat: cat?.text ?? '', color: cat?.color ?? '#6b7a8c', left: p.left, now, tag,
        sub: [kindName(p.kind, t), t('wl_plan_games', 'games {a}-{b}', { a: p.first, b: p.last }), t('wl_plan_left', '{n} of {t} left', { n: p.left, t: p.total })].join(' · '),
      };
    }),
  };
}

function heldAsNext(h: HeldGame): NextRow {
  const cat = catOf(h.cat);
  return { gameId: h.gameId, gameNo: String(h.gameNo), label: h.label, sub: join([cat?.text, h.cat?.round]), cat, newCat: false, pending: true, canHold: false };
}

export function pendingLine(p: PendingConfirm | null | undefined, t: TextFn = fill): { count: number; text: string } | null {
  if (!p || !p.count) return null;
  return { count: p.count, text: t('wl_pend_confirm', 'Waiting for you: confirm who goes through ({n}): {names}. Tap to open Results.', { n: p.count, names: p.rounds.map((r) => r.name).join('; ') }) };
}

/** What a referee tile says: the real state of the device (portal `seatText`). */
export function seatText(s: Pick<SeatState, 'status' | 'ageSec' | 'unsent' | 'online'>, stage: string, t: TextFn = fill): string {
  const base = seatBaseText(s, stage, t);
  return s.unsent ? `${base} (${t('tile_unsent', '{n} unsent', { n: s.unsent })})` : base;
}

/** The same without the unsent count. */
export function seatBaseText(s: Pick<SeatState, 'status' | 'ageSec' | 'online'>, stage: string, t: TextFn = fill): string {
  const st = s.status ?? (s.online ? 'WAITING' : 'OFFLINE');
  if (st === 'SENT') return t('j_SENT', 'Sent');
  if (st === 'EMPTY') return t('j_NOSIGN', 'Not signed in');
  if (st === 'OFFLINE') return s.ageSec != null ? t('j_OFFLINE_AGO', 'Offline · {s} ago', { s: s.ageSec >= 120 ? `${Math.round(s.ageSec / 60)} min` : `${s.ageSec} s` }) : t('hb_offline', 'Offline');
  if (st === 'DRAFT') return t('j_SCORING', 'Scoring…');
  if (stage === 'ON_MAT') return t('j_READY', 'Ready');
  if (stage === 'SCORING_OPEN') return t('j_READY_OPEN', 'Ready · no entry yet');
  return t('j_NOT_SENT', 'Not sent yet');
}

/** Signed in and online: the seat can score. */
export function seatReady(s: Pick<SeatState, 'status' | 'online'>): boolean {
  const st = s.status ?? (s.online ? 'WAITING' : 'OFFLINE');
  return st === 'SENT' || st === 'DRAFT' || st === 'WAITING';
}
