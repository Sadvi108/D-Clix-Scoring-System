// Ring queue extras from the portal (Dec 2026): category colour per game, an alert when the next game is
// another category, games on hold (and those unheld that play right after the current one), the chief's
// rounds waiting for confirmation, and what a referee seat really is doing.
import type { GameCat, HeldGame, PendingConfirm, QueueGame, RingState, Role, SeatState } from '../api/types';

export interface CatTag { key: string; text: string; color: string }

/** Same category + age group + gender = same key and colour (portal `catOf` / `catColor`). */
export function catOf(o: GameCat | null | undefined): CatTag | null {
  if (!o) return null;
  const parts = [o.name, o.ageGroup, o.gender];
  const key = parts.map((x) => x ?? '').join('|');
  return { key, text: parts.filter(Boolean).join(' · '), color: catColor(key) };
}

export function catColor(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 360;
  return `hsl(${h}, 65%, 55%)`;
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
}

const kindName = (k?: string) => (k === 'PK' ? 'PK' : k === 'CUTOFF' ? 'Cut-off' : '');
const join = (xs: (string | null | undefined)[]) => xs.filter(Boolean).join(' · ');

export function buildQueueExtras(st: RingState | null, role: Role, opts: { canHold: boolean }): QueueExtras {
  const c = st?.category;
  const nowCat = c ? catOf({ name: c.name, ageGroup: c.ageGroup, gender: c.gender }) : null;
  const held = st?.held ?? [];
  const nx = st?.next ?? (st?.queue ?? []).filter((g) => g.gameId !== st?.current?.gameId);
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
      sub: join([cat?.text, kindName(g.kind), g.roundName]),
      cat,
      newCat,
      pending: false,
      canHold: opts.canHold && g.kind === 'CUTOFF' && !g.scheduled && !!g.gameId,
    };
  });
  let catAlert: string | null = null;
  const n0 = nx[0] ? catOf(nx[0].cat) : null;
  if (st?.current && nowCat && n0 && n0.key !== nowCat.key) {
    catAlert = `Next game ${nx[0].gameNo} is another category: ${n0.text}. Finish every game of this round (and any held game) first.`;
  }
  return {
    nowCat,
    next: [...pendRows, ...rows],
    held: held.map((h) => {
      const cat = catOf(h.cat);
      return { gameId: h.gameId, gameNo: String(h.gameNo), label: h.label, sub: join([cat?.text, h.cat?.round]), cat, reason: h.reason ?? null, pending: !!h.pending };
    }),
    catAlert,
    pending: pendingLine(role === 'CHIEF' ? st?.pending : null),
  };
}

function heldAsNext(h: HeldGame): NextRow {
  const cat = catOf(h.cat);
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
