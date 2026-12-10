import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { texts, useTexts } from '@/live';
import type { Side } from '@/live/judgeView';
import { useTheme } from '@/theme/ThemeContext';
import { space } from '@/theme/tokens';
import { AthletePlate, FormClock } from '@/ui/match';
import { Button, Txt, f1 } from '@/ui/primitives';
import { DIM, DeductionPad, LockBanner, ScoreChip, SendButton, SendNote, useFlash } from '@/ui/scoring';
import { ScoreGrid } from '@/ui/scoreGrid';
import { KeypadCapture, type KeypadAction } from '@/device/keypad';
import { usePkSides, toggleSides } from './sideLayout';
import { ConfirmSend } from './ConfirmSend';
import { JudgeTopBar } from './JudgeHead';
import { gridRows, keypadUndo, receiptTime, toTenths, fromTenths, type JudgeModel } from './model';

/**
 * Chung vs Hong on one landscape screen: deduction keys on each side (the round counter on a key removes one of that
 * deduction), presentation in the centre (tap a value to open the number grid), Send bottom-centre (asks to confirm).
 */
export function ScoringPK({ j }: { j: JudgeModel }) {
  useKeepAwake();
  const router = useRouter();
  const { c } = useTheme();
  useTexts();
  const t = texts.t;
  const v = j.view;
  const { locked, notice, sendState, accLocked, presLocked } = v;
  const { width, height } = useWindowDimensions();
  const compact = height < 560; // phone in landscape
  const [bodyH, setBodyH] = useState(0);
  const [grid, setGrid] = useState<Side | null>(null);
  const [flash, showFlash] = useFlash();
  const { left: L, right: R, swapped } = usePkSides();
  // The grid holds presentation only: shut it on any change of the presentation lock or of either
  // athlete being closed (timer running again, sent, paused, out of the form…).
  const shutNow = `${presLocked}|${!!v.chung?.closed}|${!!v.hong?.closed}`;
  const [wasShut, setWasShut] = useState(shutNow);
  if (wasShut !== shutNow) { setWasShut(shutNow); setGrid(null); }
  if (!j.sheet || !v.chung || !v.hong) return null;
  // Dim only the part the phase shuts; a fully locked screen keeps its usual disabled look.
  // The reason is read out as the accessibility hint of each dimmed control.
  const dimAcc = accLocked && !locked ? t('wl_acc_locked', 'Accuracy / technical are locked: the timer has stopped.') : null;
  const dimPres = presLocked && !locked ? t('wl_pres_locked', 'Presentation opens after the operator stops the timer.') : null;
  const by = (sd: Side) => v[sd]!;
  const athlete = (sd: Side) => by(sd).athlete;
  // Nothing to score for this athlete: already sent by this judge, or out of the form.
  const closedNote = (sd: Side) => (by(sd).closed === 'SENT' ? t('wl_sent_this', 'Your score for this athlete is sent.') : by(sd).closed === 'OUT' ? t('wl_out_form', 'This athlete is not performing this form.') : undefined);
  const accSec = j.sheet.sections[0];
  const items = j.sheet.sections[1].items;
  const { major, minor } = v.keys;
  const countMajor = (sd: Side) => (major ? by(sd).local.ded[major.code] ?? 0 : 0);
  const countMinor = (sd: Side) => (minor ? by(sd).local.ded[minor.code] ?? 0 : 0);
  const accOf = (sd: Side) => by(sd).calc?.acc ?? null;
  const presOf = (sd: Side) => { const cl = by(sd).calc; return cl?.ok ? cl.pres : null; };
  const totOf = (sd: Side) => { const cl = by(sd).calc; return cl?.ok ? cl.tot : null; };

  const keyCol = compact ? Math.max(118, Math.round(width * 0.15)) : Math.min(200, Math.round(width * 0.18));
  const gap = compact ? 10 : 14;
  // Phones: equal halves so the smaller key still fits its counter and value. Both keys (and their
  // 6 pt lips) always fit the body: on a small phone they get low and put the value beside the counter.
  const split = compact ? 0.5 : 0.58;
  const keysH = Math.max(72, bodyH - gap - 12);
  const majorH = Math.round(keysH * split);
  const minorH = keysH - majorH;

  const keys = (side: Side) => {
    const m = by(side);
    return (
      <View style={{ width: keyCol, gap }}>
        {major ? <DeductionPad side={side} countLeft={side === R} kind="major" value={Math.abs(major.value)} count={m.local.ded[major.code] ?? 0} height={majorH} t={t} disabled={accLocked || !m.can[major.code]} dim={dimAcc} onTap={() => j.tap(side, major.code)} onUndo={() => j.askUndo(side, major.code)} undoDisabled={accLocked || !!m.closed} /> : null}
        {minor ? <DeductionPad side={side} countLeft={side === R} kind="minor" value={Math.abs(minor.value)} count={m.local.ded[minor.code] ?? 0} height={minorH} t={t} disabled={accLocked || !m.can[minor.code]} dim={dimAcc} onTap={() => j.tap(side, minor.code)} onUndo={() => j.askUndo(side, minor.code)} undoDisabled={accLocked || !!m.closed} /> : null}
      </View>
    );
  };
  // USB keypad: left column scores the athlete on the left of this screen, right column the right one.
  // Keys the phase refuses say why in the banner, like the portal's toast (wl_acc_locked; Enter before Stop: wl_submit_after_stop).
  const onKeypad = (a: KeypadAction) => {
    if (a.kind === 'send') {
      if (sendState === 'afterStop') showFlash(t('wl_submit_after_stop', 'You can submit after the operator stops the timer.'));
      j.pressSend();
      return;
    }
    if (a.kind === 'cancel' || locked) return;
    if (accLocked) { showFlash(t('wl_acc_locked', 'Accuracy / technical are locked: the timer has stopped.')); return; }
    const side = a.pos === 'left' ? L : R;
    const m = by(side);
    if (a.kind === 'undo') { const code = keypadUndo(m.local, v.keys); if (code) j.undo(side, code); return; }
    const k = a.kind === 'major' ? major : minor;
    if (k && m.can[k.code]) j.tap(side, k.code);
  };

  const detail = sendState === 'sent' ? receiptTime(v.receiptAt) : totOf('chung') != null && totOf('hong') != null ? `${f1(totOf(L))} · ${f1(totOf(R))}` : null;
  const label = sendState === 'ready' ? t('wl_send_both', 'Send both scores') : undefined;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground }} edges={['top', 'left', 'right', 'bottom']}>
      {/* A phone in landscape gives the status bar's height to the scoring. */}
      <StatusBar hidden={compact} />
      <KeypadCapture onAction={onKeypad} active={!grid && !j.confirming} />
      <JudgeTopBar v={v} t={t} onHome={() => router.push('/ring-status')} />
      {/* One line on a phone: the keys need the height. */}
      {flash ? <LockBanner icon="alert" bad text={flash} compact={compact} lines={1} /> : notice ? <LockBanner icon={notice.icon} text={notice.text} compact={compact} lines={1} /> : null}
      <View style={[styles.plates, { paddingHorizontal: space[4], paddingTop: compact ? 4 : 12, gap }]}>
        <View style={{ flex: 1, minWidth: 0 }}><AthletePlate side={L} mirror={false} athlete={athlete(L)} accuracy={accOf(L)} presentation={presOf(L)} compact={compact} note={closedNote(L)} t={t} /></View>
        <FormClock time={v.clock.text} form={v.formName} formNo={v.formNo} formCount={v.formCount} compact={compact} running={v.clock.running} over={v.clock.over} limit={v.clock.limit} t={t} />
        <View style={{ flex: 1, minWidth: 0 }}><AthletePlate side={R} mirror athlete={athlete(R)} accuracy={accOf(R)} presentation={presOf(R)} compact={compact} note={closedNote(R)} t={t} /></View>
      </View>

      <View style={[styles.body, { paddingHorizontal: space[4], paddingTop: compact ? 4 : 12, gap }]} onLayout={(e) => setBodyH(e.nativeEvent.layout.height - (compact ? 4 : 12))}>
        {bodyH > 0 ? keys(L) : <View style={{ width: keyCol }} />}
        {/* Phone in landscape: the rows scroll if a long name or category leaves them too little height. */}
        <ScrollView style={styles.midBox} contentContainerStyle={[styles.mid, compact && { gap: 4 }]} showsVerticalScrollIndicator={false}>
          {!compact ? (
            <View style={[styles.row, { marginBottom: 4 }, !!dimAcc && { opacity: DIM }]}>
              {[L, 'mid', R].map((k) => k === 'mid' ? (
                <View key="mid" style={styles.lbl}><Txt v="label">{accSec.label}</Txt><Txt v="caption" color="inkMuted">{`${countMajor(L)}M ${countMinor(L)}m · ${accSec.max.toFixed(1)} max · ${countMajor(R)}M ${countMinor(R)}m`}</Txt></View>
              ) : (
                <View key={k} style={[styles.fig, { backgroundColor: k === 'chung' ? c.chungSoft : c.hongSoft }]}><Txt v="scoreLg" color={k === 'chung' ? 'chungText' : 'hongText'} style={{ fontSize: 36, lineHeight: 40 }}>{f1(accOf(k as Side))}</Txt></View>
              ))}
            </View>
          ) : null}
          {items.map((it) => (
            <View key={it.code} style={styles.row}>
              <View style={[styles.stepCol, compact && { minWidth: 96 }]}>
                <ScoreChip side={L} compact={compact} dense={compact} label={it.label} value={toTenths(by(L).local.items[it.code])} disabled={presLocked || !!by(L).closed} dim={dimPres} onPress={() => setGrid(L)} />
              </View>
              <View style={[styles.lbl, !!dimPres && { opacity: DIM }]}>
                <Txt v="label" style={{ textAlign: 'center', fontSize: compact ? 12 : 14, lineHeight: compact ? 15 : 18 }}>{it.label}</Txt>
                {/* Phone in landscape: the range line gives its height to the rows (the number grid shows it). */}
                {compact ? null : <Txt v="caption" color="inkMuted" style={{ textAlign: 'center', fontSize: 12 }}>{it.hint ?? `${it.min.toFixed(1)} – ${it.max.toFixed(1)}`}</Txt>}
              </View>
              <View style={[styles.stepCol, compact && { minWidth: 96 }]}>
                <ScoreChip side={R} compact={compact} dense={compact} label={it.label} value={toTenths(by(R).local.items[it.code])} disabled={presLocked || !!by(R).closed} dim={dimPres} onPress={() => setGrid(R)} />
              </View>
            </View>
          ))}
        </ScrollView>
        {bodyH > 0 ? keys(R) : <View style={{ width: keyCol }} />}
      </View>

      <View style={[styles.foot, { paddingHorizontal: space[4], paddingVertical: compact ? 6 : 14, gap }]}>
        <Button icon="swap" variant="secondary" label={compact ? undefined : t('swap_short', 'Swap sides')} accessibilityLabel={swapped ? 'Switch colours: put blue on the left' : 'Switch colours: put red on the left'}
          onPress={toggleSides} style={{ paddingHorizontal: 12, minHeight: compact ? 56 : 64 }} />
        <SendButton state={sendState} label={label} detail={detail} compact={compact} onPress={j.pressSend} style={{ flex: 1 }} t={t} />
      </View>
      {/* A phone in landscape has no height to spare: there only a failed send gets the line (the banner and the button say the rest). */}
      {compact && sendState !== 'failed' ? null : <SendNote state={sendState} error={v.sendError} receipt={receiptTime(v.receiptAt)} showSent t={t} />}
      {grid ? (
        <ScoreGrid side={grid} title={`${athlete(grid).name} (${athlete(grid).nat})`}
          pages={[{ title: j.sheet.sections[1].label, rows: gridRows(items, by(grid).local) }]}
          onOk={(vals) => { j.setItems(grid, fromTenths(vals)); setGrid(null); }}
          onClose={() => setGrid(null)} t={t} />
      ) : null}
      <ConfirmSend j={j} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  plates: { flexDirection: 'row', alignItems: 'center' },
  body: { flex: 1, flexDirection: 'row', minHeight: 0 },
  midBox: { flex: 1, minWidth: 0 },
  mid: { flexGrow: 1, justifyContent: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepCol: { flex: 1, maxWidth: 200, minWidth: 140 },
  lbl: { flex: 1, minWidth: 80, alignItems: 'center' },
  fig: { flex: 1, maxWidth: 200, minWidth: 140, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center' },
});
