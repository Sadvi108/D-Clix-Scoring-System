// Pick-and-confirm sheets of the console. A sheet only collects a choice; the final action always
// goes through `ask`, which the console turns into an ActionSheet and `run(...)`.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import type { ActionResult, DisplayLink, GameForms, OptionsPerformance } from '@/api/types';
import type { ConsoleView, SeatTile } from '@/live/consoleView';
import { api, baseUrl, texts } from '@/live';
import { errorText } from '@/live/errorText';
import { cornerName } from '@/live/textFn';
import { PEN_BUTTON_MIN_HEIGHT, firstEnabled, penaltyButtons, penaltyColumns, penaltyReasonLabel, type PenaltyButton } from '@/live/penaltyTypes';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { QrCode } from '@/ui/QrCode';
import { ChipRow } from '@/ui/console';
import { Button, Txt } from '@/ui/primitives';
import { CenterSheet, ChoiceRow } from '@/ui/sheet';
import type { RunFn } from './useConsoleLive';

/** A confirmation the console shows through ActionSheet. */
export interface Ask {
  title: string;
  text?: string;
  /** Label of the reason box; leave out for no reason box. */
  reason?: string;
  reasonRequired?: boolean;
  okLabel?: string;
  danger?: boolean;
  go: (reason: string) => void;
  /** Label of the second button (Cancel when left out). */
  noLabel?: string;
  /** The second button, and closing the sheet; leave out to just close. */
  no?: () => void;
}
export type AskFn = (a: Ask) => void;
export interface SheetCtx { v: ConsoleView; run: RunFn; ask: AskFn; onClose: () => void }

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function SeatSheet({ v, run, ask, onClose, seat }: SheetCtx & { seat: SeatTile }) {
  const t = texts.t;
  const gameId = v.gameId;
  const canEnter = !!gameId && v.stage === 'SCORING_OPEN' && seat.status !== 'SENT';
  const [typing, setTyping] = useState(false);
  if (typing && gameId) return <TypedScores v={v} run={run} seat={seat.seat} gameId={gameId} onClose={onClose} />;
  return (
    <CenterSheet title={t('wl_ref_n', 'Judge {n}', { n: seat.seat })} subtitle={`${seat.text}${seat.device ? ` · ${seat.device}` : ''}`} onClose={onClose}>
      {canEnter ? (
        <>
          <Button label={t('wl_enter_typed', 'Enter scores for this seat')} variant="secondary" block onPress={() => setTyping(true)} />
          <Button
            label={t('wl_enter_max', 'Enter scores for this seat (maximum)')}
            variant="secondary"
            block
            onPress={() => gameId && ask({
              title: t('wl_enter_q', 'Enter scores for seat {n}?', { n: seat.seat }),
              text: t('wl_enter_text', 'Takes the maximum of every component. The athlete can end up with a medal on these scores. Use only when no real score is known.'),
              reason: t('reason', 'Reason'),
              reasonRequired: true,
              okLabel: t('wl_enter_ok', 'Enter'),
              danger: true,
              go: (reason) => void run('Enter maximum', () => api.enterForSeat(gameId, v.formNo, seat.seat, reason), t('wl_entered', 'Scores entered')),
            })}
          />
        </>
      ) : null}
      {seat.canFree ? (
        <Button
          label={t('wl_free_seat', 'Free this seat')}
          variant="danger"
          block
          onPress={() => ask({
            title: t('wl_free_q', 'Free seat {n}?', { n: seat.seat }),
            text: t('wl_free_text', 'The judge stays signed in and must pick a seat again.'),
            reason: t('reason', 'Reason'),
            okLabel: t('wl_free_seat', 'Free this seat'),
            danger: true,
            go: (reason) => void run('Free seat', () => api.releaseSeat({ ring: v.ring, seat: seat.seat, reason }), t('wl_seat_freed', 'Your ring or seat was released. Please choose again.')),
          })}
        />
      ) : null}
      {!canEnter && seat.status === 'EMPTY' ? <Txt v="body" color="inkMuted">No actions for this seat.</Txt> : null}
    </CenterSheet>
  );
}

/** Type the accuracy and presentation a seat's referee gave, one pair per athlete, with a reason (portal Dec 2026). */
function TypedScores({ v, run, seat, gameId, onClose }: { v: ConsoleView; run: RunFn; seat: number; gameId: string; onClose: () => void }) {
  const { c } = useTheme();
  const t = texts.t;
  const ath = v.athletes.filter((a) => a.corner);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const input = (k: string, ph: string) => (
    <TextInput key={k} value={vals[k] ?? ''} onChangeText={(s) => setVals({ ...vals, [k]: s.replace(',', '.') })} placeholder={ph} placeholderTextColor={c.inkMuted}
      keyboardType="decimal-pad" accessibilityLabel={ph} style={[styles.input, { flex: 1, borderColor: c.controlBorder, color: c.ink }]} />
  );
  const send = () => {
    const scores: { corner: string; accuracy: number; presentation: number }[] = [];
    let bad = false;
    ath.forEach((a, i) => {
      const x = vals[`a${i}`] ?? '', y = vals[`p${i}`] ?? '';
      if (x === '' && y === '') return;
      if (x === '' || y === '' || isNaN(parseFloat(x)) || isNaN(parseFloat(y))) { bad = true; return; }
      scores.push({ corner: a.corner, accuracy: parseFloat(x), presentation: parseFloat(y) });
    });
    if (bad || !scores.length) { setMsg(t('wl_enter_fill', 'Enter both scores for each athlete.')); return; }
    if (!reason.trim()) { setMsg(t('reason_required', 'A reason is required')); return; }
    onClose();
    void run('Enter scores', () => api.enterTyped(gameId, v.formNo, seat, scores, reason.trim()), t('wl_entered', 'Scores entered'));
  };
  return (
    <CenterSheet title={t('wl_enter_q', 'Enter scores for seat {n}?', { n: seat })} subtitle={t('wl_enter_typed_text', 'Type the accuracy and presentation score this judge gave. Use only when the judge cannot send.')} onClose={onClose}>
      {ath.map((a, i) => (
        <View key={a.corner + i} style={{ gap: 4 }}>
          <Txt v="label">{ath.length > 1 ? `${cornerName(t, a.corner)} · ` : ''}{a.name}</Txt>
          <Row>{input(`a${i}`, v.free ? t('wl_tech_short', 'TECH') : t('wl_acc_short', 'ACC'))}{input(`p${i}`, t('wl_pres_short', 'PRES'))}</Row>
        </View>
      ))}
      <TextInput value={reason} onChangeText={setReason} placeholder={`${t('reason', 'Reason')} *`} placeholderTextColor={c.inkMuted} accessibilityLabel={t('reason', 'Reason')}
        style={[styles.input, { borderColor: c.controlBorder, color: c.ink }]} />
      {msg ? <Txt v="body" color="alertText">{msg}</Txt> : null}
      <Button label={t('wl_enter_ok', 'Enter')} block onPress={send} />
    </CenterSheet>
  );
}

type WalkoverKind = 'NO_SHOW' | 'WITHDRAWN' | 'DISQUALIFIED';
const kinds = (): { value: WalkoverKind; label: string }[] => [
  { value: 'NO_SHOW', label: texts.t('wl_wo_noshow', 'Did not appear') },
  { value: 'WITHDRAWN', label: texts.t('wl_wo_withdrawn', 'Withdrawn') },
  { value: 'DISQUALIFIED', label: texts.t('wl_wo_dq', 'Disqualified') },
];

/** PK walkover: which athlete is absent and why. */
export function WalkoverSheet({ v, run, ask, onClose }: SheetCtx) {
  const [absent, setAbsent] = useState<'BLUE' | 'RED' | null>(null);
  const [kind, setKind] = useState<WalkoverKind | null>(null);
  const t = texts.t;
  const gameId = v.gameId;
  const who = (corner: 'BLUE' | 'RED') => v.athletes.find((a) => a.corner === corner)?.name ?? corner;
  const list = kinds();
  const kindLabel = list.find((k) => k.value === kind)?.label ?? '';
  return (
    <CenterSheet title={t('wl_wo_title', 'Walkover')} subtitle={t('wl_wo_who', 'Which athlete does not take part?')} onClose={onClose}>
      {(['BLUE', 'RED'] as const).map((c) => (
        <ChoiceRow key={c} label={`${cornerName(t, c)} · ${who(c)}`} on={absent === c} tone={c === 'BLUE' ? 'chung' : 'hong'} onPress={() => setAbsent(c)} />
      ))}
      <Txt v="caption" color="inkMuted">{t('wl_wo_reason', 'Reason')}</Txt>
      {list.map((k) => <ChoiceRow key={k.value} label={k.label} on={kind === k.value} onPress={() => setKind(k.value)} />)}
      <Button
        label={t('wl_ok', 'OK')}
        block
        disabled={!absent || !kind || !gameId}
        onPress={() => absent && kind && gameId && ask({
          title: t('wl_wo_confirm', 'Confirm walkover'),
          text: `${who(absent)} · ${kindLabel}. ${t('wl_wo_text', 'The other athlete is declared the winner.')}`,
          reason: t('reason', 'Reason'),
          reasonRequired: true,
          okLabel: t('confirm', 'Confirm'),
          danger: true,
          go: (reason) => void run('Walkover', () => api.walkover(gameId, absent, kind, reason), t('wl_wo_done', 'Walkover recorded')),
        })}
      />
    </CenterSheet>
  );
}

/** Chief: choose the winner of a tie, or order a rematch. */
export function TieSheet({ v, run, ask, onClose, mode }: SheetCtx & { mode: 'WINNER' | 'REMATCH' }) {
  const [entryId, setEntryId] = useState<number | null>(null);
  const [formNo, setFormNo] = useState<number | null>(null);
  const t = texts.t;
  const gameId = v.gameId;
  const tie = v.tie;
  // A PK tie has no tie block in the review: the rematch goes on one of the game's forms.
  if (!gameId || (!tie && !(mode === 'REMATCH' && v.declare?.rematchForms))) return null;
  const athletes = tie?.athletes ?? [];
  const forms = tie?.forms ?? v.declare?.rematchForms ?? [];
  const chosen = athletes.find((a) => a.entryId === entryId);
  return (
    <CenterSheet title={mode === 'WINNER' ? t('wl_tie_pick', 'Choose the winner') : t('wl_tie_rematch', 'Order a rematch')} onClose={onClose}>
      {mode === 'WINNER' ? (
        <>
          {athletes.map((a) => <ChoiceRow key={a.entryId} label={a.name} detail={[a.team, a.total ? `${t('total', 'Total')} ${a.total}` : null].filter(Boolean).join(' · ')} on={entryId === a.entryId} onPress={() => setEntryId(a.entryId)} />)}
          <Button
            label={t('wl_ok', 'OK')}
            block
            disabled={entryId == null}
            onPress={() => entryId != null && ask({
              title: t('wl_tie_win_q', 'Choose {name} as the winner?', { name: chosen?.name ?? '' }),
              text: t('wl_tie_win_text', 'The other tied athletes rank below. Release the result afterwards.'),
              reason: t('reason', 'Reason'),
              reasonRequired: true,
              okLabel: t('wl_tie_win_ok', 'Choose winner'),
              danger: true,
              go: (reason) => void run('Tie', () => api.tie(gameId, { choice: 'WINNER', winnerEntryId: entryId }, reason), t('wl_tie_win_done', 'Tie decided')),
            })}
          />
        </>
      ) : (
        <>
          {forms.length ? <Txt v="caption" color="inkMuted">{t('wl_tie_rm_form', 'Form for the rematch')}</Txt> : <Txt v="body" color="inkMuted">No form is available for a rematch.</Txt>}
          {forms.map((f) => <ChoiceRow key={f.formNo} label={`${t('wl_form_n', 'Form {n}', { n: f.formNo })}${f.name ? ` · ${f.name}` : ''}`} on={formNo === f.formNo} onPress={() => setFormNo(f.formNo)} />)}
          <Button
            label={t('wl_ok', 'OK')}
            block
            disabled={formNo == null}
            onPress={() => formNo != null && ask({
              title: t('wl_tie_rm_q', 'Order a rematch?'),
              text: t('wl_tie_rm_text', 'The tied athletes perform the chosen form again. Only the rematch score separates them; the first scores are kept. Their games return to the mat.'),
              reason: t('reason', 'Reason'),
              reasonRequired: true,
              okLabel: t('wl_tie_rm_ok', 'Order rematch'),
              danger: true,
              go: (reason) => void run('Rematch', () => api.tie(gameId, { choice: 'REMATCH', formNo }, reason), t('wl_tie_rm_done', 'Rematch ordered')),
            })}
          />
        </>
      )}
    </CenterSheet>
  );
}

/** Loads once when the sheet opens; shows the error instead of the content when it fails. */
function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    load().then((d) => { if (alive) setData(d); }, (e) => { if (alive) setError(errorText(e, texts.t)); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { data, error };
}

function Loading({ error }: { error: string | null }) {
  return error ? <Txt v="body" color="alertText">{error}</Txt> : <Txt v="body" color="inkMuted">{texts.t('wl_loading', 'Loading…')}</Txt>;
}

const BAD = ['DISQUALIFIED', 'WITHDRAWN', 'NO_SHOW'];
const perfName = (p: OptionsPerformance) => `${p.name} · ${texts.t('wl_form_n', 'Form {n}', { n: p.formNo })}${p.attempt > 1 ? ` · ${texts.t('wl_act_attempt', 'attempt {n}', { n: p.attempt })}` : ''}`;

/** The penalty / warning types as big buttons: two columns, one on a narrow window; the chosen one is highlighted, the ones this user may not apply are dimmed. */
function TypeButtons({ buttons, selected, columns, onPick }: { buttons: PenaltyButton[]; selected: string | null; columns: 1 | 2; onPick: (code: string) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {buttons.map((b) => {
        const on = b.code === selected;
        return (
          <Pressable key={b.code} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: b.disabled }} disabled={b.disabled} onPress={() => onPick(b.code)}
            style={{ width: columns === 1 ? '100%' : '48%', minHeight: PEN_BUTTON_MIN_HEIGHT, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.md, borderWidth: 2,
              alignItems: 'center', justifyContent: 'center', borderColor: on ? c.chung : c.hairline, backgroundColor: on ? c.chungSoft : c.surfaceRaised, opacity: b.disabled ? 0.4 : 1 }}>
            <Txt v="label" style={{ textAlign: 'center' }}>{b.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Penalties, restart, re-perform, disqualify and reinstate (web `moreModal`). */
export function MoreSheet({ v, run, ask, onClose }: SheetCtx) {
  const gameId = v.gameId;
  const chief = v.role === 'CHIEF';
  const { width } = useWindowDimensions();
  const { data: o, error } = useLoad(() => api.options(gameId ?? ''));
  const [perfId, setPerfId] = useState<number | null>(null);
  const [typeCode, setTypeCode] = useState<string | null>(null);
  const [pick, setPick] = useState<'dq' | 'reinstate' | null>(null);
  const [who, setWho] = useState<'RESTART' | 'REPERFORM' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  if (!gameId) return null;
  if (!o) return <CenterSheet title={texts.t('wl_more', 'Penalties & Warnings')} onClose={onClose}><Loading error={error} /></CenterSheet>;

  const pk = o.kind === 'PK';
  const live = o.performances.filter((p) => !BAD.includes(p.status));
  const dq = o.performances.filter((p) => p.status === 'DISQUALIFIED');
  const perf = live.find((p) => p.performanceId === perfId) ?? null;
  const types = perf ? o.penaltyTypes[String(perf.ruleSetId)] ?? [] : [];
  const buttons = penaltyButtons(types, chief, texts.t);
  // Like the portal, the sheet starts on the first type the user may apply.
  const typeSel = buttons.find((b) => b.code === typeCode && !b.disabled)?.code ?? firstEnabled(buttons);
  const type = types.find((t) => t.code === typeSel) ?? null;
  const pens = o.performances.flatMap((p) => p.penalties.map((x) => ({ p, x })));
  const formNo = o.formNo ?? live[0]?.formNo ?? v.formNo;
  // Athletes performing the open form: with two on the mat, restart / re-perform ask which one.
  const running = live.filter((p) => p.formNo === formNo && ['OPEN', 'SUBMITTED', 'FINALIZED'].includes(p.status));

  if (pick) {
    const list = pick === 'dq' ? live : dq;
    const seen = new Set<number>();
    const ents = list.filter((p) => !seen.has(p.entryId) && !!seen.add(p.entryId));
    const choose = (entryId: number | null, name: string) => {
      const dqing = pick === 'dq';
      ask({
        title: dqing ? texts.t('wl_dq_q', 'Disqualify {name}?', { name }) : texts.t('wl_ri_q', 'Reinstate {name}?', { name }),
        text: dqing ? texts.t('wl_dq_text', 'The result is recalculated. A reason is required.') : texts.t('wl_ri_text', 'The disqualification is undone. A reason is required.'),
        reason: texts.t('reason', 'Reason'),
        reasonRequired: true,
        okLabel: dqing ? texts.t('wl_dq_ok', 'Disqualify') : texts.t('wl_ri_ok', 'Reinstate'),
        danger: dqing,
        go: (reason) => void run(dqing ? 'Disqualify' : 'Reinstate', () => (dqing ? api.disqualify(o.gameId, entryId, reason) : api.reinstate(o.gameId, entryId, reason)), dqing ? texts.t('wl_dq_done', 'Disqualified') : texts.t('wl_ri_done', 'Reinstated')),
      });
    };
    return (
      <CenterSheet title={pick === 'dq' ? texts.t('wl_dq_who', 'Who is disqualified?') : texts.t('wl_ri_who', 'Who is reinstated?')} onClose={onClose}>
        {ents.map((p) => <Button key={p.entryId} label={p.name} variant="secondary" block onPress={() => choose(p.entryId, p.name)} />)}
        {ents.length > 1 ? <Button label={texts.t('wl_dq_all', 'Everyone in this game')} variant="secondary" block onPress={() => choose(null, texts.t('wl_dq_all', 'Everyone in this game'))} /> : null}
        <Button label={texts.t('wl_tw_back', 'Back')} variant="ghost" block onPress={() => setPick(null)} />
      </CenterSheet>
    );
  }

  const applyPenalty = () => {
    if (!perf || !type) return;
    ask({
      title: `${type.label} −${type.value}`,
      text: perfName(perf),
      reason: penaltyReasonLabel(buttons.find((b) => b.code === type.code), texts.t),
      reasonRequired: type.requireReason,
      okLabel: texts.t('wl_pen_apply', 'Apply penalty'),
      go: (reason) => void run('Penalty', () => api.penalty(o.gameId, perf.performanceId, type.code, reason), texts.t('wl_pen_applied', 'Penalty applied')),
    });
  };
  const two = running.length > 1;
  /** p: the athlete chosen (two on the mat); null with one athlete, or for both (re-perform only). */
  const restartFor = (p: OptionsPerformance | null) => {
    const target = p ?? running[0] ?? live[0];
    const rule = target ? o.rules[String(target.ruleSetId)] ?? null : null;
    if (rule && !rule.restartAllowed) { setMsg(texts.t('wl_rs_notallowed', 'Restart is not allowed by this rule set. Use Perform again.')); return; }
    const info = rule ? ` ${texts.t('wl_rs_info', 'Restarts used: {used} of {max}. Restart penalty {pen}.', { used: target?.restartsUsed ?? 0, max: rule.maxRestarts ?? '∞', pen: rule.restartPenalty ?? '0' })}` : '';
    ask({
      title: texts.t('wl_rs_q', 'Restart form {n}?', { n: formNo }),
      text: `${two && p ? `${p.name}. ` : ''}${texts.t('wl_rs_text', 'The athlete restarts the form. The rule set decides the penalty. The operator presses Start again.')}${info}`,
      reason: texts.t('reason', 'Reason'),
      reasonRequired: true,
      okLabel: texts.t('wl_act_restart', 'Restart'),
      danger: true,
      go: (reason) => void run('Restart', () => api.restart(o.gameId, 'RESTART', reason, two && p ? p.entryId : undefined), (r) => ((r as ActionResult | undefined)?.outcome === 'DISQUALIFIED' ? texts.t('wl_rs_dq', 'Disqualified: restart limit reached') : texts.t('wl_rs_done', 'Restart ordered'))),
    });
  };
  const reperformFor = (p: OptionsPerformance | null) => ask({
    title: texts.t('wl_rp_q', 'Perform form {n} again?', { n: formNo }),
    text: `${two ? (p ? `${p.name}. ` : `${texts.t('wl_both', 'Both athletes')}. `) : ''}${texts.t('wl_rp_text', 'No penalty. The scores of this form are replaced. The operator presses Start again.')}`,
    reason: texts.t('reason', 'Reason'),
    reasonRequired: true,
    okLabel: texts.t('wl_act_reperform', 'Perform again'),
    danger: true,
    go: (reason) => void run('Re-perform', () => api.restart(o.gameId, 'REPERFORM', reason, two && p ? p.entryId : undefined), texts.t('wl_rp_done', 'Performance ordered again')),
  });
  const restart = () => (two ? setWho('RESTART') : restartFor(null));
  const reperform = () => (two ? setWho('REPERFORM') : reperformFor(null));

  if (who) {
    const go = (p: OptionsPerformance | null) => { setWho(null); if (who === 'RESTART') restartFor(p); else reperformFor(p); };
    return (
      <CenterSheet title={who === 'RESTART' ? texts.t('wl_rs_who', 'Who restarts?') : texts.t('wl_rp_who', 'Who performs again?')} onClose={onClose}>
        {running.map((p) => <Button key={p.performanceId} label={`${cornerName(texts.t, p.corner ?? 'SOLO')} · ${p.name}`} variant="secondary" block onPress={() => go(p)} />)}
        {who === 'REPERFORM' ? <Button label={texts.t('wl_both', 'Both athletes')} variant="secondary" block onPress={() => go(null)} /> : null}
        <Button label={texts.t('wl_tw_back', 'Back')} variant="ghost" block onPress={() => setWho(null)} />
      </CenterSheet>
    );
  }

  return (
    <CenterSheet title={texts.t('wl_more', 'Penalties & Warnings')} onClose={onClose}>
      <Txt v="overline" color="inkMuted">{texts.t('wl_act_penalty', 'Penalty')}</Txt>
      {live.length ? (
        <>
          <Txt v="caption" color="inkMuted">{texts.t('wl_pen_athlete', 'Athlete and form')}</Txt>
          {live.map((p) => <ChoiceRow key={p.performanceId} label={perfName(p)} on={perfId === p.performanceId} onPress={() => { setPerfId(p.performanceId); setTypeCode(null); }} />)}
          {perf ? (
            <>
              <Txt v="caption" color="inkMuted">{texts.t('wl_pen_type', 'Penalty type')}</Txt>
              {buttons.length ? <TypeButtons buttons={buttons} selected={typeSel} columns={penaltyColumns(width)} onPick={setTypeCode} /> : <Txt v="body" color="inkMuted">{texts.t('wl_pen_none', 'No penalty types for this rule set.')}</Txt>}
            </>
          ) : null}
          <Button label={texts.t('wl_pen_apply', 'Apply penalty')} block disabled={!perf || !type} onPress={applyPenalty} />
        </>
      ) : <Txt v="body" color="inkMuted">No athlete can take a penalty now.</Txt>}

      {pens.length ? (
        <>
          <Txt v="overline" color="inkMuted">{texts.t('wl_pen_current', 'Penalties on this game')}</Txt>
          {pens.map(({ p, x }) => (
            <Row key={x.penaltyId}>
              <Txt v="body" style={{ flex: 1, minWidth: 200 }}>{`${p.name} · ${texts.t('wl_form_n', 'Form {n}', { n: p.formNo })} · ${x.label} −${x.value}${x.reason ? ` (${x.reason})` : ''}`}</Txt>
              {chief ? (
                <Button label={texts.t('wl_pen_remove', 'Remove')} variant="danger" onPress={() => ask({
                  title: texts.t('wl_pen_remove_q', 'Remove this penalty?'),
                  text: `${p.name} · ${x.label} −${x.value}\n${texts.t('wl_pen_remove_text', 'The reason is kept in the audit.')}`,
                  reason: texts.t('reason', 'Reason'),
                  reasonRequired: true,
                  okLabel: texts.t('wl_pen_remove', 'Remove'),
                  danger: true,
                  go: (reason) => void run('Remove penalty', () => api.voidPenalty(x.penaltyId, reason), texts.t('wl_pen_removed', 'Penalty removed')),
                })} />
              ) : null}
            </Row>
          ))}
        </>
      ) : null}

      {chief ? (
        <>
          <Txt v="overline" color="inkMuted">{texts.t('wl_act_restart', 'Restart')} / {texts.t('wl_act_dq', 'Disqualify')}</Txt>
          {msg ? <Txt v="body" color="alertText">{msg}</Txt> : null}
          <Row>
            <Button label={texts.t('wl_act_restart', 'Restart')} variant="secondary" disabled={!running.length} onPress={restart} />
            <Button label={texts.t('wl_act_reperform', 'Perform again')} variant="secondary" disabled={!running.length} onPress={reperform} />
            {!pk ? <Button label={texts.t('wl_act_dq', 'Disqualify')} variant="danger" disabled={!live.length} onPress={() => setPick('dq')} /> : null}
            {!pk && dq.length ? <Button label={texts.t('wl_act_reinstate', 'Reinstate')} variant="secondary" onPress={() => setPick('reinstate')} /> : null}
          </Row>
          <Txt v="caption" color="inkMuted">{running.length
            ? `${texts.t('wl_act_help_restart', 'Restart: the athlete stops or makes a mistake; the rule set decides the penalty and how many are allowed.')} ${texts.t('wl_act_help_reperform', "Perform again: the organiser's fault (music, mat, equipment); no penalty, the old scores are cancelled.")}`
            : live.length ? texts.t('wl_act_help_none', 'Restart and Perform again are available once a form has started, until the game is released.')
              : texts.t('wl_act_help_out', 'Nobody is left to score in this game (disqualified, withdrawn or absent), so there is nothing to perform again. Use Reinstate if the disqualification was a mistake.')}</Txt>
          {pk ? <Txt v="caption" color="inkMuted">{texts.t('wl_pk_dq_note', 'In a head-to-head game use Walkover to disqualify an athlete.')}</Txt> : null}
        </>
      ) : null}
    </CenterSheet>
  );
}

export type FormsMode = 'pk' | 'game' | 'round';
const formsTitle = (mode: FormsMode) => ({ pk: texts.t('wl_sf_title', 'Forms of this game'), game: texts.t('wl_gf_title', 'Form of this game'), round: texts.t('wl_rf_title', 'Forms of this round') })[mode];

/** Forms: a PK game (web `formsModal`), one cut-off game, or the whole round (chief) — portal Dec 2026. */
export function FormsSheet({ v, run, ask, onClose, mode = 'pk', roundId }: Omit<SheetCtx, 'v'> & { v: Pick<ConsoleView, 'gameId'>; mode?: FormsMode; roundId?: number | null }) {
  const gameId = v.gameId;
  const { data: o, error } = useLoad(() => (mode === 'round' ? api.roundForms(roundId ?? 0) : api.forms(gameId ?? '')));
  const [sel, setSel] = useState<number[] | null>(null);
  if (mode === 'round' ? !roundId : !gameId) return null;
  if (!o) return <CenterSheet title={formsTitle(mode)} onClose={onClose}><Loading error={error} /></CenterSheet>;
  return <FormsBody o={o} mode={mode} target={mode === 'round' ? roundId! : o.gameId ?? gameId!} run={run} ask={ask} onClose={onClose} sel={sel} setSel={setSel} />;
}

function formsHint(mode: FormsMode, o: GameForms, editable: boolean): string {
  const t = texts.t;
  if (mode === 'pk') return editable ? t('wl_sf_hint', 'Choose the form of each round. You can change them until a judge has sent a score. If the game was already started, it goes back to ready and you press Start again.') : t('wl_sf_locked', 'A judge has already sent a score, so the forms can no longer be changed.');
  if (mode === 'game') return editable ? t('wl_gf_hint', 'Only this game performs the form you choose; the rest of the round keeps its forms. Possible until the form starts. A reason is required.') : t('wl_gf_closed', 'This game has already started, so its form cannot be changed.');
  if (!editable) return t('wl_rf_closed', 'This round is closed or its qualifiers are confirmed: its forms cannot be changed.');
  return o.canAddRemove ? t('wl_rf_hint', 'Every athlete of the round performs these forms. Nothing is scored yet, so forms can be changed, added or removed.')
    : t('wl_rf_hint_locked', 'Every athlete of the round performs these forms. A form with a lock is already scored and cannot be changed; the others can be changed.');
}

function FormsBody({ o, mode, target, run, ask, onClose, sel, setSel }: { o: GameForms; mode: FormsMode; target: string | number; run: SheetCtx['run']; ask: AskFn; onClose: () => void; sel: number[] | null; setSel: (s: number[]) => void }) {
  const initial = o.forms.map((f) => f.formId ?? o.available.find((a) => a.name === f.name)?.formId ?? 0);
  const ids = sel ?? (initial.length ? initial : [0]);
  const editable = o.editable ?? !o.locked;
  const lock = (i: number) => !!o.forms[i]?.locked;
  const addRem = mode === 'pk' ? editable : mode === 'round' ? editable && !!o.canAddRemove : false;
  const opts = o.available.map((a) => ({ value: String(a.formId), label: a.name }));
  const set = (i: number, id: number) => setSel(ids.map((x, j) => (j === i ? id : x)));
  const t = texts.t;
  const save = () => ask({
    title: formsTitle(mode),
    reason: t('reason', 'Reason'),
    reasonRequired: mode !== 'pk',
    okLabel: t('wl_sf_save', 'Save forms'),
    go: (reason) => void run('Forms', () => (mode === 'round' ? api.setRoundForms(Number(target), ids, reason) : api.setForms(String(target), ids, reason)),
      mode === 'round' ? t('wl_rf_done', 'Forms of the round saved') : mode === 'game' ? t('wl_gf_done', 'Form of this game changed') : t('wl_sf_done', 'Forms saved.')),
  });
  return (
    <CenterSheet title={formsTitle(mode)} subtitle={formsHint(mode, o, editable)} onClose={onClose}>
      {ids.map((id, i) => (
        <View key={i} style={{ gap: 4 }}>
          <Txt v="label">{t('wl_form_n', 'Form {n}', { n: i + 1 })}{lock(i) ? ' 🔒' : ''}</Txt>
          {!editable || lock(i) ? <Txt v="body" color="inkMuted">{o.available.find((a) => a.formId === id)?.name ?? o.forms[i]?.name ?? '–'}</Txt>
            : <ChipRow value={String(id)} options={opts} onChange={(x) => set(i, Number(x))} />}
        </View>
      ))}
      {editable ? (
        <>
          {addRem ? (
            <Row>
              <Button label={t('wl_sf_add', '+ Add form')} variant="secondary" disabled={ids.length >= 10} onPress={() => setSel([...ids, 0])} />
              <Button label={t('wl_sf_remove', '− Remove last')} variant="secondary" disabled={ids.length <= 1 || lock(ids.length - 1)} onPress={() => setSel(ids.slice(0, -1))} />
            </Row>
          ) : null}
          <Button label={t('wl_sf_save', 'Save forms')} block disabled={ids.some((x) => !x)} onPress={save} />
        </>
      ) : null}
    </CenterSheet>
  );
}

const tvModes = (): { value: string; label: string }[] => [
  { value: '', label: texts.t('wl_tv_follow', 'Follow the operator') },
  { value: 'callup', label: texts.t('mode_CALLUP', 'Call-up') },
  { value: 'clock', label: texts.t('mode_LIVECLOCK', 'Live clock') },
  { value: 'result', label: texts.t('mode_RESULT', 'Result') },
];

/** The new TV address, with an optional fixed view. No clipboard module is installed, so the text is selectable. */
export function TvLinkSheet({ link, onClose }: { link: DisplayLink; onClose: () => void }) {
  const router = useRouter();
  const t = texts.t;
  const [mode, setMode] = useState('');
  const key = link.displayKey ?? link.key ?? '';
  // The TV page lives next to the API: the site root is the server address before `/api/v…`.
  const root = baseUrl().replace(/\/+$/, '').replace(/\/api(\/v\d+)?(\/.*)?$/, '');
  const url = key ? `${root}/display/${key}?lang=${texts.lang()}${mode ? `&mode=${mode}` : ''}` : null;
  // Short address /tv/CODE and its QR code, made again when the fixed view changes (portal Dec 2026).
  const [made, setMade] = useState<{ mode: string; url: string } | null>(null);
  const short = made && made.mode === mode ? made.url : null;
  useEffect(() => {
    let alive = true;
    if (key) api.shortLink(key, texts.lang(), mode).then((s) => { if (alive) setMade({ mode, url: s.url }); }, () => {});
    return () => { alive = false; };
  }, [key, mode]);
  return (
    <CenterSheet title={t('wl_tv_title', 'TV link, ring {ring}', { ring: link.ring })} subtitle={t('wl_tv_open', 'Open this address on the venue display. It is shown only once.')} onClose={onClose}>
      <Txt v="caption" color="inkMuted">{t('wl_tv_fixed', 'This screen shows')}</Txt>
      <ChipRow value={mode} options={tvModes()} onChange={setMode} />
      {url ? (
        <>
          {short ? (
            <>
              <Txt v="caption" color="inkMuted">{t('wl_tv_short', 'Short address: type it in the TV browser')}</Txt>
              <Txt v="heading" selectable>{short.replace(/^https?:\/\//, '')}</Txt>
              <Txt v="caption" color="inkMuted">{t('wl_tv_scan', 'Or scan the QR code with the TV or a phone')}</Txt>
              <View style={{ alignItems: 'center' }}><QrCode value={short} size={176} /></View>
            </>
          ) : null}
          <Txt v="caption" color="inkMuted">{t('wl_tv_long', 'Full address')}</Txt>
          <Txt v="body" selectable style={{ fontSize: 14 }}>{url}</Txt>
          <Txt v="caption" color="inkMuted">Press and hold an address to select and copy it. The old link no longer works.</Txt>
          <Button label={t('wl_open', 'Open')} icon="tv" variant="secondary" block onPress={() => { onClose(); router.push({ pathname: '/scoreboard', params: { key } }); }} />
        </>
      ) : <Txt v="body" color="alertText">The server sent no display key. Try again, or open the TV link from the web console.</Txt>}
      <Button label={t('wl_close', 'Close')} variant="secondary" block onPress={onClose} />
    </CenterSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space[2], flexWrap: 'wrap' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], fontSize: 16 },
});
