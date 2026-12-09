// One submit per form, as the portal: a form this tablet has sent stays locked even when a state
// from before the send arrives later (a poll in flight during the send can bring `my.sent: false`).
// Keyed by official, ring, game, form and attempt: a restart, re-perform or rematch gives a new
// performanceId, so only that opens scoring again; the server has no way to reopen a sent score.
// Filled by store listeners, never while rendering; screens read `store` through useStore.
import type { Current, Profile, RingState } from '../api/types';
import { attemptKey } from './judgeAthletes';
import type { OutboxEvent } from './outbox';
import { createStore, type Store } from './store';

/** Read only: the latch never writes to the stores it listens to. */
type Source<T extends object> = Pick<Store<T>, 'get' | 'subscribe'>;

export function createSentLatch(o: {
  ring: Source<{ state: RingState | null }>;
  notice: Source<{ last: OutboxEvent | null; at: number }>;
  session: Source<{ profile: Pick<Profile, 'officialId' | 'ring'> | null }>;
}) {
  const store = createStore<{ owner: string; keys: ReadonlySet<string> }>({ owner: '', keys: new Set() });
  const keyFor = (officialId: number, ring: string, cur: Current) =>
    `${officialId}|${ring}|${cur.gameId}|${cur.formNo ?? 1}|${attemptKey(cur)}`;

  const who = () => {
    const pr = o.session.get().profile;
    return pr?.ring ? { officialId: pr.officialId, ring: pr.ring } : null;
  };
  // Another official or ring on this tablet: nothing latched before is theirs.
  const owned = () => {
    const w = who();
    const owner = w ? `${w.officialId}|${w.ring}` : '';
    if (store.get().owner !== owner) store.set({ owner, keys: new Set() });
    return w;
  };
  const change = (key: string, on: boolean) => {
    const keys = store.get().keys;
    if (keys.has(key) === on) return;
    const next = new Set(keys);
    if (on) next.add(key); else next.delete(key);
    store.set({ keys: next });
  };

  const onState = () => {
    const w = owned();
    const cur = o.ring.get().state?.current;
    if (!w || !cur) return;
    const key = keyFor(w.officialId, w.ring, cur);
    if (cur.my?.sent) change(key, true);
    // Back on the mat with the clock not started and not sent: a restart on a server that sends no
    // performanceId (same key). Both are asked for because a late poll is only a timing case.
    else if (cur.stage === 'ON_MAT' && (cur.clock == null || cur.clock.state === 'READY')) change(key, false);
  };

  const onEvent = () => {
    const w = owned();
    const e = o.notice.get().last;
    const cur = o.ring.get().state?.current;
    if (!w || !cur || e?.kind !== 'sent') return;
    const j = e.job;
    if (j.ring !== w.ring || j.gameId !== cur.gameId || j.formNo !== (cur.formNo ?? 1)) return;
    if (j.officialId != null && j.officialId !== w.officialId) return;
    // A job saved before attempts were stored on it counts for the current attempt.
    if (j.attempt != null && j.attempt !== attemptKey(cur)) return;
    change(keyFor(w.officialId, w.ring, cur), true);
  };

  o.ring.subscribe(onState);
  o.notice.subscribe(onEvent);
  o.session.subscribe(() => { owned(); });
  onState();

  return { store, keyFor };
}

export type SentLatch = ReturnType<typeof createSentLatch>;
