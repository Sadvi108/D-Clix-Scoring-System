import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SheetItem } from '@/api/types';
import { texts, useTexts } from '@/live';
import { useTheme } from '@/theme/ThemeContext';
import { space } from '@/theme/tokens';
import { Txt, f1 } from '@/ui/primitives';
import { ScoreGrid } from '@/ui/scoreGrid';
import { DIM, DeductionPad, LockBanner, ScoreChip, SendButton, SendNote, useFlash } from '@/ui/scoring';
import { KeypadCapture, type KeypadAction } from '@/device/keypad';
import { ConfirmSend } from './ConfirmSend';
import { JudgeTopBar, SoloHead, partsLine } from './JudgeHead';
import { gridRows, keypadUndo, receiptTime, toTenths, fromTenths, type JudgeModel } from './model';

/**
 * Freestyle (Cut-off, one entry, blue), laid out like the judge tablet manual: −0.3 key on the left, −0.1 key on the
 * right (the round counter on a key removes one), Technical skills (6.0) and Presentation (4.0) items in the centre.
 * Tapping an item opens the number grid: Technical page, OK, Presentation page, OK. Send asks to confirm.
 */
export function ScoringFreestyle({ j }: { j: JudgeModel }) {
  useKeepAwake();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width >= 700;
  const short = width > height && height < 520; // phone in landscape
  const side3 = wide && width > height; // tablet in landscape: keys either side of the two sections
  const [grid, setGrid] = useState<number | null>(null); // page to open: 0 Technical, 1 Presentation
  const [flash, showFlash] = useFlash();
  useTexts();
  const t = texts.t;
  const v = j.view;
  const { accLocked, presLocked } = v;
  // Shut the grid on any change of the part locks (Stop, Continue, sent, paused…) or of the athlete
  // being closed: its pages were built for the parts open when it was opened.
  const shutNow = `${accLocked}|${presLocked}|${!!v.chung?.closed}`;
  const [wasShut, setWasShut] = useState(shutNow);
  if (wasShut !== shutNow) { setWasShut(shutNow); setGrid(null); }
  const chung = v.chung;
  if (!j.sheet || !chung) return null;
  const { locked, notice, sendState } = v;
  // Dim only the part the phase shuts; a fully locked screen keeps its usual disabled look.
  // The reason is read out as the accessibility hint of each dimmed control.
  const dimAcc = accLocked && !locked ? t('wl_acc_locked', 'Accuracy / technical are locked: the timer has stopped.') : null;
  const dimPres = presLocked && !locked ? t('wl_pres_locked', 'Presentation opens after the operator stops the timer.') : null;
  const { major, minor } = v.keys;
  const [secA, secB] = j.sheet.sections;
  const tech = secA.items ?? [];
  const pres = secB.items;
  const presMax = Math.round(pres.reduce((a, it) => a + it.max, 0) * 10) / 10;
  const cl = chung.calc;
  const techPts = cl?.techSum ?? null; // technical sum (running)
  const presPts = cl?.ok ? cl.presSum : null;
  const total = cl?.ok ? cl.tot : null;
  const padH = short ? 84 : wide ? 180 : 120; // phone in landscape: the whole key shows above the footer
  // The grid pages only the part(s) open now: technical while the timer runs, presentation after Stop, both without phases.
  const gridPages = [
    ...(accLocked ? [] : [{ sec: 0, title: `${secA.label} (${secA.max.toFixed(1)})`, rows: gridRows(tech, chung.local) }]),
    ...(presLocked ? [] : [{ sec: 1, title: `${secB.label} (${presMax.toFixed(1)})`, rows: gridRows(pres, chung.local) }]),
  ];

  const send = j.pressSend;
  const headEl = (
    <SoloHead compact={short} athlete={chung.athlete} badge="Freestyle" t={t} clock={v.clock} formName={v.formName} formNo={v.formNo} formCount={v.formCount}
            total={chung.closed ? null : cl?.tot ?? null}
            parts={chung.closed || !cl ? null : partsLine([t('wl_acc_short', 'ACC'), t('wl_pres_short', 'PRES')], cl.techSum, cl.presSum, cl.ded)} />
  );

  // USB keypad: 7/9 = −0.3, 4/6 = −0.1 (either column), 1/3 = undo last, Enter = send.
  // Refused keys say why, like the portal's toast.
  const onKeypad = (a: KeypadAction) => {
    if (a.kind === 'send') {
      if (sendState === 'afterStop') showFlash(t('wl_submit_after_stop', 'You can submit after the operator stops the timer.'));
      send();
      return;
    }
    if (a.kind === 'cancel' || locked) return;
    if (accLocked) { showFlash(t('wl_acc_locked', 'Accuracy / technical are locked: the timer has stopped.')); return; }
    if (a.kind === 'undo') { const code = keypadUndo(chung.local, v.keys); if (code) j.undo('chung', code); return; }
    const k = a.kind === 'major' ? major : minor;
    if (k && chung.can[k.code]) j.tap('chung', k.code);
  };

  const pad = (kind: 'major' | 'minor') => {
    const d = kind === 'major' ? major : minor;
    if (!d) return null;
    return (
      <DeductionPad side="solo" kind={kind} value={Math.abs(d.value)} count={chung.local.ded[d.code] ?? 0} height={padH}
        countLeft={side3 && kind === 'major'} style={side3 ? { width: Math.min(200, Math.round(width * 0.16)) } : { flex: 1 }}
        t={t} disabled={accLocked || !chung.can[d.code]} dim={dimAcc} onTap={() => j.tap('chung', d.code)} onUndo={() => j.askUndo('chung', d.code)} undoDisabled={accLocked || !!chung.closed} />
    );
  };

  const section = (title: string, max: number, got: number | null, list: SheetItem[], page: number) => {
    // Section 0 (technical) opens while the timer runs, section 1 (presentation) after Stop.
    const shut = page === 0 ? accLocked : presLocked;
    const dim = page === 0 ? dimAcc : dimPres;
    return (
      <View style={{ gap: space[2], flex: 1, minWidth: 0 }}>
        <View style={[styles.secHead, { borderBottomColor: c.hairline }, !!dim && { opacity: DIM }]}>
          <Txt v="label" style={{ fontSize: 16 }}>{title} ({max.toFixed(1)})</Txt>
          <Txt v="scoreMd" color="chungText" style={{ fontSize: 20 }}>{f1(got)}</Txt>
        </View>
        {list.map((it) => (
          <View key={it.code} style={styles.crit}>
            <Txt v="body" style={[{ flex: 1, minWidth: 0 }, !!dim && { opacity: DIM }]}>{it.label}</Txt>
            <View style={{ width: wide ? 96 : 84 }}>
              <ScoreChip side="solo" compact label={it.label} value={toTenths(chung.local.items[it.code])} disabled={shut || !!chung.closed} dim={dim} onPress={() => setGrid(page)} />
            </View>
          </View>
        ))}
      </View>
    );
  };

  const items2 = (
    <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? space[5] : space[4], flex: 1, minWidth: 0 }}>
      {section(secA.label, secA.max, techPts, tech, 0)}
      {section(secB.label, presMax, presPts, pres, 1)}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground }} edges={['top', 'left', 'right']}>
      {/* A phone in landscape gives the status bar's height to the scoring. */}
      <StatusBar hidden={short} />
      <KeypadCapture onAction={onKeypad} active={grid == null && !j.confirming} />
      <JudgeTopBar v={v} t={t} onHome={() => router.push('/ring-status')} />
      {flash ? <LockBanner icon="alert" bad text={flash} compact={short} /> : notice ? <LockBanner icon={notice.icon} text={notice.text} compact={short} /> : null}
      {/* A phone in landscape scrolls the athlete and clock with the scoring, so the keys get the height. */}
      {short ? null : headEl}

      <ScrollView contentContainerStyle={[styles.body, short && { padding: space[2], gap: space[2] }, wide && { maxWidth: 1200, alignSelf: 'center', width: '100%' }]}>
        {short ? <View style={{ marginHorizontal: -space[3], marginTop: -space[2] }}>{headEl}</View> : null}
        {side3 ? (
          <View style={{ flexDirection: 'row', gap: space[5], alignItems: 'flex-start' }}>
            {pad('minor')}
            {items2}
            {pad('major')}
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 10 }}>{pad('minor')}{pad('major')}</View>
            {items2}
          </>
        )}
        <Txt v="caption" color="inkMuted">
          Tap a score to open the number grid. Deductions come off {(j.view.keys.major ?? j.view.keys.minor)?.target === 'TOTAL' ? 'the total' : (j.view.keys.major ?? j.view.keys.minor)?.target === 'PRESENTATION' ? j.sheet.sections[1].label : j.sheet.sections[0].label}. Time and boundary penalties are applied by the referee.
        </Txt>
      </ScrollView>

      <View style={[styles.foot, { borderTopColor: c.hairline, paddingBottom: insets.bottom + space[3] }, wide && { alignItems: 'center', paddingHorizontal: space[6] }, short && { paddingTop: space[2], paddingBottom: insets.bottom + space[2] }]}>
        <View style={[styles.sendCol, wide && { flexShrink: 1, minWidth: 0 }]}>
          {sendState === 'sent' ? (
            <SendButton state="sent" compact detail={receiptTime(v.receiptAt)} style={wide ? { minWidth: 320 } : null} t={t} />
          ) : (
            <SendButton compact state={sendState} detail={total != null ? f1(total) : null} onPress={send} style={wide ? { minWidth: 320 } : null} t={t} />
          )}
          <SendNote state={sendState} error={v.sendError} t={t} style={styles.note} />
        </View>
      </View>

      {grid != null && gridPages.length ? (
        <ScoreGrid side="solo" title={`${chung.athlete.name} (${chung.athlete.nat})`} startPage={Math.max(0, gridPages.findIndex((p) => p.sec === grid))}
          pages={gridPages}
          onOk={(vals) => { j.setItems('chung', fromTenths(vals)); setGrid(null); }}
          onClose={() => setGrid(null)} t={t} />
      ) : null}
      <ConfirmSend j={j} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  body: { padding: space[4], gap: space[4] },
  secHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderBottomWidth: 1, paddingBottom: 6 },
  crit: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  foot: { borderTopWidth: 1, paddingHorizontal: space[4], paddingTop: space[3], gap: 10 },
  sendCol: { gap: 4 },
  note: { paddingHorizontal: 0, paddingBottom: 0 },
});
