// Feeds the judge screens from the live stores: ring state, sheet, local taps, outbox.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Corner, Current } from '@/api/types';
import { judgeLocal, loadSheet, outbox, outboxNotice, poller, retrySheet, session, sheetKey, sheets, texts, useLive, useOutbox, useSession, useTexts } from '@/live';
import { confirm } from '@/ui/confirm';
import { attemptKey, openCorners } from '@/live/judgeAthletes';
import type { LocalCtx } from '@/live/judgeLocal';
import { buildJudgeView } from '@/live/judgeView';
import { useStore } from '@/live/useStore';
import { makeModel, type JudgeModel } from './model';

// One submit per form, as the portal: a form this tablet has sent (official, ring, game, form,
// attempt) stays locked even when a state from before the send arrives later. A restart, re-perform
// or rematch gives a new attempt, so only that opens scoring again; the server has no way to
// reopen a sent score. Filled by store listeners (not while rendering) and kept outside the screen,
// so leaving it and coming back, or a queued send going out meanwhile, is not forgotten.
const sentForms = new Set<string>();
const formId = (officialId: number | undefined, ring: string, cur: Current) =>
  `${officialId ?? ''}|${ring}|${cur.gameId}|${cur.formNo ?? 1}|${attemptKey(cur)}`;
let latching = false;
function startSentLatch() {
  if (latching) return;
  latching = true;
  const here = () => {
    const pr = session.store.get().profile;
    const cur = poller.store.get().state?.current;
    return pr?.ring && cur ? { id: formId(pr.officialId, pr.ring, cur), pr, cur } : null;
  };
  poller.store.subscribe(() => {
    const h = here();
    if (h?.cur.my?.sent) sentForms.add(h.id);
    // Back on the mat and not sent: a restart on a server without performanceId (same key). A state
    // from before the send cannot say ON_MAT, since sending needs scoring open.
    else if (h?.cur.stage === 'ON_MAT') sentForms.delete(h.id);
  });
  outboxNotice.subscribe(() => {
    const e = outboxNotice.get().last;
    const h = here();
    if (h && e?.kind === 'sent' && e.job.ring === h.pr.ring && e.job.gameId === h.cur.gameId && e.job.formNo === (h.cur.formNo ?? 1)
      && (e.job.officialId == null || e.job.officialId === h.pr.officialId)) sentForms.add(h.id);
  });
}

export function useJudgeLive(): JudgeModel {
  const sess = useSession();
  const live = useLive();
  const box = useOutbox();
  const note = useStore(outboxNotice);
  const tx = useTexts();
  const sh = useStore(sheets);
  useStore(judgeLocal.store);
  const [now, setNow] = useState(() => Date.now());
  const [confirming, setConfirming] = useState(false);
  const latest = useRef<JudgeModel | null>(null);

  useEffect(startSentLatch, []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const p = sess.profile;
  const cur = live.state?.current ?? null;
  const ring = p?.ring ?? null;
  const gameId = cur?.gameId ?? null;
  const formNo = cur?.formNo ?? null;
  const method = cur?.method ?? null;
  const hasDraft = !!cur?.my?.draft;
  const lang = tx.lang;
  // Only the athletes this judge still scores, keyed by the attempt (a restart starts a new one).
  const attempt = cur ? attemptKey(cur) : '';
  const ctx: LocalCtx | null = cur && ring
    ? { ring, gameId: cur.gameId, formNo: cur.formNo ?? 1, corners: openCorners(cur), attempt }
    : null;
  const key = gameId ? sheetKey(gameId, formNo) : null;
  const raw = key ? sh.byKey[key] : undefined;

  useEffect(() => {
    if (gameId && method === 'APP') loadSheet(gameId, formNo);
  }, [gameId, formNo, method, lang]);

  useEffect(() => {
    if (raw !== null || !key || !gameId) return;
    const t = setTimeout(() => { retrySheet(key); loadSheet(gameId, formNo); }, 3000);
    return () => clearTimeout(t);
  }, [raw, key, gameId, formNo]);

  // Restore only when the form or the presence of a saved draft changes, not on every poll.
  const cornerKey = cur ? openCorners(cur).join(',') : '';
  useEffect(() => {
    if (!ring || !gameId) return;
    const draft = poller.store.get().state?.current?.my?.draft;
    judgeLocal.restore({ ring, gameId, formNo: formNo ?? 1, corners: cornerKey.split(',').filter(Boolean) as Corner[], attempt }, draft);
  }, [ring, gameId, formNo, cornerKey, hasDraft, attempt]);

  const sheet = raw && raw !== 'loading' ? raw : null;
  const queued = !!ctx && box.jobs.some((j) => j.ring === ctx.ring && j.gameId === ctx.gameId && j.formNo === ctx.formNo);
  const view = buildJudgeView({
    state: live.state,
    seat: p?.seat ?? null,
    conn: live.conn,
    sheet,
    local: (corner: Corner) => (ctx ? judgeLocal.get(ctx, corner) : { ded: {}, items: {} }),
    queued,
    lastEvent: note.last,
    lastEventAt: note.at,
    stateAt: live.stateAt,
    sinceRecvMs: Math.max(0, now - live.stateAt),
    sentLatch: !!cur && !!ring && sentForms.has(formId(p?.officialId, ring, cur)),
    t: texts.t,
  });

  // `latest` is only read after the judge answers the undo question, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const model = makeModel({
    view,
    sheet,
    local: judgeLocal,
    ctx,
    confirming,
    setConfirming,
    onSend: () => {
      if (!ctx || !p) return;
      judgeLocal.cancelDraft();
      void outbox
        .add({ ring: ctx.ring, gameId: ctx.gameId, formNo: ctx.formNo, scores: judgeLocal.payload(ctx), officialId: p.officialId })
        .then(() => poller.pollNow());
    },
    ask: confirm,
    t: texts.t,
    latest: () => latest.current ?? model,
  });
  useLayoutEffect(() => { latest.current = model; });
  return model;
}
