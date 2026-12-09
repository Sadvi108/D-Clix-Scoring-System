// Pick-and-confirm sheets of the console. A sheet only collects a choice; the final action always
// goes through `ask`, which the console turns into an ActionSheet and `run(...)`.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import type { ActionResult, DisplayLink, GameForms, OptionsPerformance } from '@/api/types';
import type { ConsoleView, SeatTile } from '@/live/consoleView';
import { api, baseUrl, texts } from '@/live';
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
  const gameId = v.gameId;
  const canEnter = !!gameId && v.stage === 'SCORING_OPEN' && seat.status !== 'SENT';
  const [typing, setTyping] = useState(false);
  if (typing && gameId) return <TypedScores v={v} run={run} seat={seat.seat} gameId={gameId} onClose={onClose} />;
  return (
    <CenterSheet title={`Referee J${seat.seat}`} subtitle={`${seat.text}${seat.device ? ` · ${seat.device}` : ''}`} onClose={onClose}>
      {canEnter ? (
        <>
          <Button label="Enter scores for this seat" variant="secondary" block onPress={() => setTyping(true)} />
          <Button
            label="Enter scores for this seat (maximum)"
            variant="secondary"
            block
            onPress={() => gameId && ask({
              title: `Enter scores for seat ${seat.seat}?`,
              text: 'Takes the maximum of every component. The athlete can end up with a medal on these scores. Use only when no real score is known.',
              reason: 'Reason (device failure…)',
              reasonRequired: true,
              okLabel: 'Enter',
              go: (reason) => void run('Enter maximum', () => api.enterForSeat(gameId, v.formNo, seat.seat, reason), 'Scores entered'),
            })}
          />
        </>
      ) : null}
      {seat.canFree ? (
        <Button
          label="Free this seat"
          variant="danger"
          block
          onPress={() => ask({
            title: `Free seat J${seat.seat}?`,
            text: 'The device is signed out of this seat and the seat can be taken again.',
            reason: 'Reason (optional)',
            okLabel: 'Free seat',
            danger: true,
            go: (reason) => void run('Free seat', () => api.releaseSeat({ ring: v.ring, seat: seat.seat, reason }), `Seat J${seat.seat} freed`),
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
  const ath = v.athletes.filter((a) => a.corner);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const input = (k: string, ph: string) => (
    <TextInput key={k} value={vals[k] ?? ''} onChangeText={(t) => setVals({ ...vals, [k]: t.replace(',', '.') })} placeholder={ph} placeholderTextColor={c.inkMuted}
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
    if (bad || !scores.length) { setMsg('Enter both scores for each athlete.'); return; }
    if (!reason.trim()) { setMsg('Enter a reason.'); return; }
    onClose();
    void run('Enter scores', () => api.enterTyped(gameId, v.formNo, seat, scores, reason.trim()), 'Scores entered');
  };
  return (
    <CenterSheet title={`Enter scores for seat ${seat}?`} subtitle="Type the accuracy and presentation score this referee gave. Use only when the referee cannot send." onClose={onClose}>
      {ath.map((a, i) => (
        <View key={a.corner + i} style={{ gap: 4 }}>
          <Txt v="label">{ath.length > 1 ? `${a.corner === 'BLUE' ? 'Blue' : 'Red'} · ` : ''}{a.name}</Txt>
          <Row>{input(`a${i}`, v.free ? 'TECH' : 'ACC')}{input(`p${i}`, 'PRES')}</Row>
        </View>
      ))}
      <TextInput value={reason} onChangeText={setReason} placeholder="Reason *" placeholderTextColor={c.inkMuted} accessibilityLabel="Reason"
        style={[styles.input, { borderColor: c.controlBorder, color: c.ink }]} />
      {msg ? <Txt v="body" color="alertText">{msg}</Txt> : null}
      <Button label="Enter" block onPress={send} />
    </CenterSheet>
  );
}

type WalkoverKind = 'NO_SHOW' | 'WITHDRAWN' | 'DISQUALIFIED';
const KINDS: { value: WalkoverKind; label: string; detail: string }[] = [
  { value: 'NO_SHOW', label: 'No-show', detail: 'The athlete did not appear' },
  { value: 'WITHDRAWN', label: 'Withdrawn', detail: 'The athlete withdrew' },
  { value: 'DISQUALIFIED', label: 'Disqualified', detail: 'The athlete is disqualified' },
];

/** PK walkover: which athlete is absent and why. */
export function WalkoverSheet({ v, run, ask, onClose }: SheetCtx) {
  const [absent, setAbsent] = useState<'BLUE' | 'RED' | null>(null);
  const [kind, setKind] = useState<WalkoverKind | null>(null);
  const gameId = v.gameId;
  const who = (corner: 'BLUE' | 'RED') => v.athletes.find((a) => a.corner === corner)?.name ?? corner;
  const kindLabel = KINDS.find((k) => k.value === kind)?.label ?? '';
  return (
    <CenterSheet title="Walkover" subtitle="Choose the absent athlete" onClose={onClose}>
      {(['BLUE', 'RED'] as const).map((c) => (
        <ChoiceRow key={c} label={`${c === 'BLUE' ? 'Blue' : 'Red'} · ${who(c)}`} on={absent === c} tone={c === 'BLUE' ? 'chung' : 'hong'} onPress={() => setAbsent(c)} />
      ))}
      {KINDS.map((k) => <ChoiceRow key={k.value} label={k.label} detail={k.detail} on={kind === k.value} onPress={() => setKind(k.value)} />)}
      <Button
        label="Continue"
        block
        disabled={!absent || !kind || !gameId}
        onPress={() => absent && kind && gameId && ask({
          title: `${kindLabel}: ${who(absent)}?`,
          text: `${who(absent === 'BLUE' ? 'RED' : 'BLUE')} wins by walkover.`,
          reason: 'Reason',
          reasonRequired: true,
          okLabel: 'Confirm walkover',
          danger: true,
          go: (reason) => void run('Walkover', () => api.walkover(gameId, absent, kind, reason), 'Walkover recorded'),
        })}
      />
    </CenterSheet>
  );
}

/** Chief: choose the winner of a tie, or order a rematch. */
export function TieSheet({ v, run, ask, onClose, mode }: SheetCtx & { mode: 'WINNER' | 'REMATCH' }) {
  const [entryId, setEntryId] = useState<number | null>(null);
  const [formNo, setFormNo] = useState<number | null>(null);
  const gameId = v.gameId;
  const tie = v.tie;
  // A PK tie has no tie block in the review: the rematch goes on one of the game's forms.
  if (!gameId || (!tie && !(mode === 'REMATCH' && v.declare?.rematchForms))) return null;
  const athletes = tie?.athletes ?? [];
  const forms = tie?.forms ?? v.declare?.rematchForms ?? [];
  const chosen = athletes.find((a) => a.entryId === entryId);
  return (
    <CenterSheet title={mode === 'WINNER' ? 'Choose the winner' : 'Order a rematch'} onClose={onClose}>
      {mode === 'WINNER' ? (
        <>
          {athletes.map((a) => <ChoiceRow key={a.entryId} label={a.name} detail={[a.team, a.total ? `Total ${a.total}` : null].filter(Boolean).join(' · ')} on={entryId === a.entryId} onPress={() => setEntryId(a.entryId)} />)}
          <Button
            label="Continue"
            block
            disabled={entryId == null}
            onPress={() => entryId != null && ask({
              title: `Winner: ${chosen?.name ?? ''}?`,
              text: 'The chief referee decides the tie in favour of this athlete.',
              reason: 'Reason',
              reasonRequired: true,
              okLabel: 'Confirm winner',
              go: (reason) => void run('Tie', () => api.tie(gameId, { choice: 'WINNER', winnerEntryId: entryId }, reason), 'Tie decided'),
            })}
          />
        </>
      ) : (
        <>
          {forms.length ? <Txt v="caption" color="inkMuted">Form for the rematch</Txt> : <Txt v="body" color="inkMuted">No form is available for a rematch.</Txt>}
          {forms.map((f) => <ChoiceRow key={f.formNo} label={f.name ? `${f.name} · F${f.formNo}` : `Form ${f.formNo}`} on={formNo === f.formNo} onPress={() => setFormNo(f.formNo)} />)}
          <Button
            label="Continue"
            block
            disabled={formNo == null}
            onPress={() => formNo != null && ask({
              title: 'Order a rematch?',
              text: `The tied athletes perform form ${formNo} again.`,
              reason: 'Reason',
              reasonRequired: true,
              okLabel: 'Order rematch',
              go: (reason) => void run('Rematch', () => api.tie(gameId, { choice: 'REMATCH', formNo }, reason), 'Rematch ordered'),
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
    load().then((d) => { if (alive) setData(d); }, (e) => { if (alive) setError(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { data, error };
}

function Loading({ error }: { error: string | null }) {
  return error ? <Txt v="body" color="alertText">{error}</Txt> : <Txt v="body" color="inkMuted">Loading…</Txt>;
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
        title: `${dqing ? 'Disqualify' : 'Reinstate'} ${name}?`,
        text: dqing ? 'The athlete is disqualified from this game.' : 'The athlete is put back in the game.',
        reason: 'Reason',
        reasonRequired: true,
        okLabel: dqing ? 'Disqualify' : 'Reinstate',
        danger: dqing,
        go: (reason) => void run(dqing ? 'Disqualify' : 'Reinstate', () => (dqing ? api.disqualify(o.gameId, entryId, reason) : api.reinstate(o.gameId, entryId, reason)), dqing ? 'Athlete disqualified' : 'Athlete reinstated'),
      });
    };
    return (
      <CenterSheet title={pick === 'dq' ? 'Disqualify whom?' : 'Reinstate whom?'} onClose={onClose}>
        {ents.map((p) => <Button key={p.entryId} label={p.name} variant="secondary" block onPress={() => choose(p.entryId, p.name)} />)}
        {ents.length > 1 ? <Button label="Everybody" variant="secondary" block onPress={() => choose(null, 'everybody')} /> : null}
        <Button label="Back" variant="ghost" block onPress={() => setPick(null)} />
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
    if (rule && !rule.restartAllowed) { setMsg('A restart is not allowed in this game.'); return; }
    const info = rule ? ` Restarts used ${target?.restartsUsed ?? 0}/${rule.maxRestarts ?? '∞'}, penalty ${rule.restartPenalty ?? '0'}.` : '';
    ask({
      title: `Restart form ${formNo}?`,
      text: `${two && p ? `${p.name}. ` : ''}The form starts again.${info}`,
      reason: 'Reason',
      reasonRequired: true,
      okLabel: 'Restart',
      danger: true,
      go: (reason) => void run('Restart', () => api.restart(o.gameId, 'RESTART', reason, two && p ? p.entryId : undefined), (r) => ((r as ActionResult | undefined)?.outcome === 'DISQUALIFIED' ? 'Restart limit reached: disqualified' : 'Restarted')),
    });
  };
  const reperformFor = (p: OptionsPerformance | null) => ask({
    title: `Re-perform form ${formNo}?`,
    text: `${two ? (p ? `${p.name}. ` : 'Both athletes. ') : ''}The athlete performs the form again, without a restart penalty.`,
    reason: 'Reason',
    reasonRequired: true,
    okLabel: 'Re-perform',
    danger: true,
    go: (reason) => void run('Re-perform', () => api.restart(o.gameId, 'REPERFORM', reason, two && p ? p.entryId : undefined), 'Re-perform ordered'),
  });
  const restart = () => (two ? setWho('RESTART') : restartFor(null));
  const reperform = () => (two ? setWho('REPERFORM') : reperformFor(null));

  if (who) {
    const go = (p: OptionsPerformance | null) => { setWho(null); if (who === 'RESTART') restartFor(p); else reperformFor(p); };
    return (
      <CenterSheet title={who === 'RESTART' ? 'Restart for whom?' : 'Re-perform for whom?'} onClose={onClose}>
        {running.map((p) => <Button key={p.performanceId} label={`${p.corner === 'RED' ? 'Red' : p.corner === 'BLUE' ? 'Blue' : 'Athlete'} · ${p.name}`} variant="secondary" block onPress={() => go(p)} />)}
        {who === 'REPERFORM' ? <Button label="Both" variant="secondary" block onPress={() => go(null)} /> : null}
        <Button label="Back" variant="ghost" block onPress={() => setWho(null)} />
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
                  text: `${p.name} · ${x.label} −${x.value}`,
                  reason: 'Reason',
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
          <Txt v="overline" color="inkMuted">Restart and disqualification</Txt>
          {msg ? <Txt v="body" color="alertText">{msg}</Txt> : null}
          <Row>
            <Button label="Restart" variant="secondary" disabled={!running.length} onPress={restart} />
            <Button label="Re-perform" variant="secondary" disabled={!running.length} onPress={reperform} />
            {!pk ? <Button label="Disqualify" variant="danger" disabled={!live.length} onPress={() => setPick('dq')} /> : null}
            {!pk && dq.length ? <Button label="Reinstate" variant="secondary" onPress={() => setPick('reinstate')} /> : null}
          </Row>
          <Txt v="caption" color="inkMuted">{running.length
            ? 'Restart: the athlete stops or makes a mistake; the rule set decides the penalty and how many are allowed. Perform again: the organiser\'s fault (music, mat, equipment); no penalty, the old scores are cancelled.'
            : live.length ? 'Restart and Perform again are available once a form has started, until the game is released.'
              : 'Nobody is left to score in this game (disqualified, withdrawn or absent), so there is nothing to perform again. Use Reinstate if the disqualification was a mistake.'}</Txt>
          {pk ? <Txt v="caption" color="inkMuted">In a PK game use Walkover with Disqualified.</Txt> : null}
        </>
      ) : null}
    </CenterSheet>
  );
}

export type FormsMode = 'pk' | 'game' | 'round';
const formsTitle = (mode: FormsMode) => ({ pk: texts.t('wl_sf_title', 'Forms of this game'), game: 'Form of this game', round: 'Forms of this round' })[mode];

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
  if (mode === 'pk') return editable ? 'One form per round of this game.' : 'The forms are locked: scoring has started.';
  if (mode === 'game') return editable ? 'Only this game performs the form you choose; the rest of the round keeps its forms. Possible until the form starts. A reason is required.' : 'This game has already started, so its form cannot be changed.';
  if (!editable) return 'This round is closed or its qualifiers are confirmed: its forms cannot be changed.';
  return o.canAddRemove ? 'Every athlete of the round performs these forms. Nothing is scored yet, so forms can be changed, added or removed.'
    : 'Every athlete of the round performs these forms. A form with a lock is already scored and cannot be changed; the others can be changed.';
}

function FormsBody({ o, mode, target, run, ask, onClose, sel, setSel }: { o: GameForms; mode: FormsMode; target: string | number; run: SheetCtx['run']; ask: AskFn; onClose: () => void; sel: number[] | null; setSel: (s: number[]) => void }) {
  const initial = o.forms.map((f) => f.formId ?? o.available.find((a) => a.name === f.name)?.formId ?? 0);
  const ids = sel ?? (initial.length ? initial : [0]);
  const editable = o.editable ?? !o.locked;
  const lock = (i: number) => !!o.forms[i]?.locked;
  const addRem = mode === 'pk' ? editable : mode === 'round' ? editable && !!o.canAddRemove : false;
  const opts = o.available.map((a) => ({ value: String(a.formId), label: a.name }));
  const set = (i: number, id: number) => setSel(ids.map((x, j) => (j === i ? id : x)));
  const save = () => ask({
    title: mode === 'round' ? 'Save the forms of this round?' : 'Save the forms of this game?',
    reason: mode === 'pk' ? 'Reason (optional)' : 'Reason',
    reasonRequired: mode !== 'pk',
    okLabel: 'Save',
    go: (reason) => void run('Forms', () => (mode === 'round' ? api.setRoundForms(Number(target), ids, reason) : api.setForms(String(target), ids, reason)),
      mode === 'round' ? 'Forms of the round saved' : mode === 'game' ? 'Form of this game changed' : 'Forms saved'),
  });
  return (
    <CenterSheet title={formsTitle(mode)} subtitle={formsHint(mode, o, editable)} onClose={onClose}>
      {ids.map((id, i) => (
        <View key={i} style={{ gap: 4 }}>
          <Txt v="label">Form {i + 1}{lock(i) ? ' · locked' : ''}</Txt>
          {!editable || lock(i) ? <Txt v="body" color="inkMuted">{o.available.find((a) => a.formId === id)?.name ?? o.forms[i]?.name ?? '–'}</Txt>
            : <ChipRow value={String(id)} options={opts} onChange={(x) => set(i, Number(x))} />}
        </View>
      ))}
      {editable ? (
        <>
          {addRem ? (
            <Row>
              <Button label="Add a form" variant="secondary" disabled={ids.length >= 10} onPress={() => setSel([...ids, 0])} />
              <Button label="Remove last" variant="secondary" disabled={ids.length <= 1 || lock(ids.length - 1)} onPress={() => setSel(ids.slice(0, -1))} />
            </Row>
          ) : null}
          <Button label="Save forms" block disabled={ids.some((x) => !x)} onPress={save} />
        </>
      ) : null}
    </CenterSheet>
  );
}

const TV_MODES: { value: string; label: string }[] = [
  { value: '', label: 'Follow the operator' },
  { value: 'callup', label: 'Call-up' },
  { value: 'clock', label: 'Clock' },
  { value: 'result', label: 'Result' },
];

/** The new TV address, with an optional fixed view. No clipboard module is installed, so the text is selectable. */
export function TvLinkSheet({ link, onClose }: { link: DisplayLink; onClose: () => void }) {
  const router = useRouter();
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
    <CenterSheet title={`TV link · Ring ${link.ring}`} subtitle="Open this address in the TV browser." onClose={onClose}>
      <Txt v="caption" color="inkMuted">Fixed view</Txt>
      <ChipRow value={mode} options={TV_MODES} onChange={setMode} />
      {url ? (
        <>
          {short ? (
            <>
              <Txt v="caption" color="inkMuted">Short address: type it in the TV browser</Txt>
              <Txt v="heading" selectable>{short.replace(/^https?:\/\//, '')}</Txt>
              <Txt v="caption" color="inkMuted">Or scan the QR code with the TV or a phone</Txt>
              <View style={{ alignItems: 'center' }}><QrCode value={short} size={176} /></View>
            </>
          ) : null}
          <Txt v="caption" color="inkMuted">Full address</Txt>
          <Txt v="body" selectable style={{ fontSize: 14 }}>{url}</Txt>
          <Txt v="caption" color="inkMuted">Press and hold an address to select and copy it. The old link no longer works.</Txt>
          <Button label="Open on this device" icon="tv" variant="secondary" block onPress={() => { onClose(); router.push({ pathname: '/scoreboard', params: { key } }); }} />
        </>
      ) : <Txt v="body" color="alertText">The server sent no display key. Try again, or open the TV link from the web console.</Txt>}
      <Button label="Close" variant="secondary" block onPress={onClose} />
    </CenterSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space[2], flexWrap: 'wrap' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], fontSize: 16 },
});
