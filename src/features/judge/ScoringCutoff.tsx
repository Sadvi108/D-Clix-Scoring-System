import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { texts, useTexts } from '@/live';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { flag } from '@/ui/flag';
import { MatchBar } from '@/ui/match';
import { Txt, f1 } from '@/ui/primitives';
import { DIM, DeductionPad, LockBanner, ScoreChip, ScoreSummary, SendButton, SendNote, useFlash } from '@/ui/scoring';
import { ScoreGrid } from '@/ui/scoreGrid';
import { KeypadCapture, type KeypadAction } from '@/device/keypad';
import { ConfirmSend } from './ConfirmSend';
import { gridRows, keypadUndo, receiptTime, toTenths, fromTenths, type JudgeModel } from './model';

/** One athlete (Cut-off, any entry type). Tap a presentation value for the number grid; Send asks to confirm, then shows the receipt. */
export function ScoringCutoff({ j }: { j: JudgeModel }) {
  useKeepAwake();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width >= 700;
  const short = width > height && height < 520; // phone in landscape
  const twoCol = width >= 900 || (width > height && width >= 640); // landscape: keys on the left, presentation on the right
  const [grid, setGrid] = useState(false);
  const [flash, showFlash] = useFlash();
  useTexts();
  const t = texts.t;
  const v = j.view;
  // Phone in landscape after Stop: lower keys, so every presentation row fits beside them without scrolling.
  const keyH = short ? (twoCol && v.phase === 'PRESENTATION' ? 96 : 116) : twoCol ? 260 : wide ? 200 : 168;
  // The grid holds presentation only: shut it on any change of the presentation lock or of the athlete
  // being closed (timer running again, sent, paused, out of the form…).
  const shutNow = `${v.presLocked}|${!!v.chung?.closed}`;
  const [wasShut, setWasShut] = useState(shutNow);
  if (wasShut !== shutNow) { setWasShut(shutNow); setGrid(false); }
  const chung = v.chung;
  if (!j.sheet || !chung) return null;
  const { locked, notice, sendState, accLocked, presLocked } = v;
  // Dim only the part the phase shuts; a fully locked screen keeps its usual disabled look.
  // The reason is read out as the accessibility hint of each dimmed control.
  const dimAcc = accLocked && !locked ? t('wl_acc_locked', 'Accuracy / technical are locked: the timer has stopped.') : null;
  const dimPres = presLocked && !locked ? t('wl_pres_locked', 'Presentation opens after the operator stops the timer.') : null;
  const { major, minor } = v.keys;
  const items = j.sheet.sections[1].items;
  const calc = chung.calc;
  const accuracy = calc?.acc ?? null;
  const presentation = calc?.ok ? calc.pres : null;
  const total = calc?.ok ? calc.tot : null;

  const send = j.pressSend;

  // USB keypad: either column scores the one athlete; Enter sends. Refused keys say why (the portal's toast).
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground }} edges={['top', 'left', 'right']}>
      <KeypadCapture onAction={onKeypad} active={!grid && !j.confirming} />
      <MatchBar onHome={() => router.push('/ring-status')} compact={!wide || short} matchNo={v.gameNo} ring={wide ? t('wl_tab_ring', 'Ring {ring}', { ring: v.ring }) : undefined} category={wide ? v.category : v.category.replace(' · Cut-off', '')} round={v.round} judgeNo={v.seat ?? undefined} connection={wide ? (v.conn ? 'online' : 'offline') : undefined} t={t} />
      {flash ? <LockBanner icon="alert" bad text={flash} compact={short} /> : notice ? <LockBanner icon={notice.icon} text={notice.text} compact={short} /> : null}
      <View style={[styles.who, { backgroundColor: c.chungSoft }, short && { paddingVertical: 4 }]}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
            <View style={[styles.tag, { backgroundColor: c.chung }]}><Txt v="overline" color="#ffffff" style={{ fontSize: 10 }}>{chung.athlete.entryId}</Txt></View>
            {flag(chung.athlete.nat) ? <Txt style={{ fontSize: 20, lineHeight: 24 }}>{flag(chung.athlete.nat)}</Txt> : null}
            <Txt v="overline" color="inkMuted">{chung.athlete.nat}</Txt>
            {/* Phone in landscape: the name shares the first line, leaving the height to the scoring. */}
            {short ? <Txt v="title" numberOfLines={1} style={{ flex: 1, minWidth: 0, textTransform: 'uppercase', fontSize: 16 }}>{chung.athlete.name}</Txt> : null}
          </View>
          {short ? null : <Txt v="title" numberOfLines={1} style={{ textTransform: 'uppercase', fontSize: wide ? 22 : 17 }}>{chung.athlete.name}</Txt>}
          {chung.athlete.members?.length && !short ? <Txt v="caption" color="inkMuted" numberOfLines={1}>{chung.athlete.members.join(' · ')}</Txt> : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Txt v="scoreHero" color={v.clock.over ? 'alertText' : v.clock.running ? 'goldText' : 'ink'} style={{ fontSize: short ? 26 : 34, lineHeight: short ? 26 : 34 }}>{v.clock.text}</Txt>
          <Txt v="overline" color="inkMuted" style={{ fontSize: 10 }}>{v.formName} · {t('wl_form_x_of', 'form {n}/{m}', { n: v.formNo, m: v.formCount })}</Txt>
          {wide && !short && v.clock.limit ? <Txt v="caption" color="inkMuted" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>{v.clock.limit}</Txt> : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.body, wide && { maxWidth: twoCol ? 1200 : 720, alignSelf: 'center', width: '100%' }, twoCol && { flexDirection: 'row', gap: space[6], alignItems: 'flex-start' }, short && { paddingVertical: space[1] }]}>
        <View style={{ gap: space[3], flex: twoCol ? 1 : undefined }}>
        <View style={styles.keys}>
          {minor ? <DeductionPad side="solo" kind="minor" value={Math.abs(minor.value)} count={chung.local.ded[minor.code] ?? 0} height={keyH} style={{ flex: 1 }} t={t} disabled={accLocked || !chung.can[minor.code]} dim={dimAcc} onTap={() => j.tap('chung', minor.code)} onUndo={() => j.askUndo('chung', minor.code)} undoDisabled={accLocked || !!chung.closed} /> : null}
          {major ? <DeductionPad side="solo" kind="major" value={Math.abs(major.value)} count={chung.local.ded[major.code] ?? 0} height={keyH} style={{ flex: 1.2 }} t={t} disabled={accLocked || !chung.can[major.code]} dim={dimAcc} onTap={() => j.tap('chung', major.code)} onUndo={() => j.askUndo('chung', major.code)} undoDisabled={accLocked || !!chung.closed} /> : null}
        </View>
        <View style={[styles.accRow, !!dimAcc && { opacity: DIM }]}>
          <Txt v="caption" color="inkMuted" style={{ flex: 1 }}>Tap the round counter on a key to remove one of that deduction.</Txt>
          <View style={{ alignItems: 'flex-end', paddingRight: 4 }}>
            <Txt v="overline" color="inkMuted" style={{ fontSize: 10 }}>{j.sheet.sections[0].label}</Txt>
            <Txt v="scoreLg">{f1(accuracy)}</Txt>
          </View>
        </View>
        </View>
        <View style={{ gap: short ? space[2] : space[3], flex: twoCol ? 1 : undefined, paddingTop: twoCol && !short ? space[2] : 0 }}>
          {twoCol && !short ? <Txt v="overline" color="inkMuted" style={dimPres ? { opacity: DIM } : null}>{t('wl_pres_full', 'Presentation')} · tap a score to open the number grid</Txt> : null}
        {items.map((it) => (
          <View key={it.code} style={styles.crit}>
            <View style={[{ flex: 1, minWidth: 0 }, !!dimPres && { opacity: DIM }]}>
              <Txt v="label" numberOfLines={short ? 1 : undefined}>{it.label}</Txt>
              {/* Phone in landscape: one line per row, so every presentation row fits without scrolling. */}
              {short ? null : <Txt v="caption" color="inkMuted">{it.hint ?? `${it.min.toFixed(1)} – ${it.max.toFixed(1)}`}</Txt>}
            </View>
            <View style={{ width: short ? 132 : twoCol ? 220 : 164 }}>
              <ScoreChip side="solo" compact label={it.label} value={toTenths(chung.local.items[it.code])} disabled={presLocked || !!chung.closed} dim={dimPres} onPress={() => setGrid(true)} />
            </View>
          </View>
        ))}
        </View>
      </ScrollView>

      <View style={[styles.foot, { borderTopColor: c.hairline, paddingBottom: insets.bottom + space[3] }, wide && { alignItems: 'center' }, short && { flexDirection: 'row', justifyContent: 'space-between', paddingTop: space[2], paddingBottom: insets.bottom + space[2] }]}>
        <ScoreSummary accuracy={accuracy} presentation={presentation} labels={[j.sheet.sections[0].label, j.sheet.sections[1].label]} compact t={t} />
        <View style={[styles.sendCol, short && { flexShrink: 1, minWidth: 0 }]}>
          {sendState === 'sent' ? (
            <SendButton state="sent" compact detail={receiptTime(v.receiptAt)} style={wide ? { minWidth: 360 } : null} t={t} />
          ) : (
            <SendButton compact state={sendState} label={sendState === 'ready' ? t('wl_send_form', 'Submit Form {n}', { n: v.formNo }) : undefined} detail={total != null ? f1(total) : null} onPress={send} style={wide ? { minWidth: 360 } : null} t={t} />
          )}
          {/* A phone in landscape has no height to spare: there the banner already says Submit waits for Stop. */}
          {short && sendState === 'afterStop' ? null : <SendNote state={sendState} error={v.sendError} t={t} style={styles.note} />}
        </View>
      </View>

      {grid ? (
        <ScoreGrid side="solo" title={`${chung.athlete.name} (${chung.athlete.nat})`}
          pages={[{ title: j.sheet.sections[1].label, rows: gridRows(items, chung.local) }]}
          onOk={(vals) => { j.setItems('chung', fromTenths(vals)); setGrid(false); }}
          onClose={() => setGrid(false)} t={t} />
      ) : null}
      <ConfirmSend j={j} />
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3] },
  tag: { height: 20, paddingHorizontal: 6, borderRadius: radius.sm, justifyContent: 'center' },
  body: { padding: space[4], gap: space[3] },
  keys: { flexDirection: 'row', gap: 10 },
  accRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
  crit: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  foot: { borderTopWidth: 1, paddingHorizontal: space[4], paddingTop: space[3], gap: 10, marginTop: 'auto' },
  sendCol: { gap: 4 },
  note: { paddingHorizontal: 0, paddingBottom: 0 },
});
