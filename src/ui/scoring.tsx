import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { fill as english, type TextFn } from '@/live/textFn';
import { useTheme } from '@/theme/ThemeContext';
import { fonts, radius, space } from '@/theme/tokens';
import { Icon, Txt, f1, type IconName } from './primitives';

type KeySide = 'chung' | 'hong' | 'solo';

/**
 * The big deduction key. Each press is one TAP event; a firm haptic confirms it without looking.
 * The round counter in the corner shows how many of this deduction are recorded; tapping it removes one (per-type undo).
 */
export function DeductionPad({ side, kind, value, count, disabled, dim, onTap, onUndo, undoDisabled, height, style, countLeft, t = english }: {
  side: KeySide; kind: 'major' | 'minor'; value: number; count: number; disabled?: boolean; onTap: () => void; onUndo?: () => void; undoDisabled?: boolean; height: number; style?: StyleProp<ViewStyle>; countLeft?: boolean;
  /**
   * Shut by the scoring phase (portal `.lock-acc`): the reason, read out as the accessibility hint.
   * The whole key, counter included, then fades to {@link DIM}.
   */
  dim?: string | null;
  t?: TextFn;
}) {
  const { c } = useTheme();
  // Cut-off ('solo') has one athlete and uses the blue (Chung) colour; red is PK only.
  const fill = side === 'hong' ? c.hong : c.chung;
  const lip = side === 'hong' ? c.hongDeep : c.chungDeep;
  const fg = '#ffffff';
  // On a narrow key (phone landscape, PK columns) the round counter would cover the label and value:
  // keep its corner free and fit the value in the space below it.
  const [w, setW] = useState(0);
  const small = height < 120;
  const narrow = w > 0 && w < 300;
  // A low narrow key (small phone in landscape): no room under the counter, so the value sits beside it.
  const tight = narrow && height < 96;
  // When tight the counter shrinks so it stays inside the key.
  const ring = onUndo ? (tight ? Math.min(40, height - 8) : small ? 40 : 50) : small ? 24 : 32;
  const padTop = narrow && !tight ? (small ? 6 : 10) + ring : 0;
  const ringLeft = countLeft ?? side === 'hong';
  // Too little room under the counter: drop the word (the value says it) and let the value use the space.
  const noLabel = tight || (narrow && height - padTop < 64);
  const room = height - padTop - (noLabel ? 10 : 24);
  const big = tight ? Math.max(18, Math.min(30, Math.round(height * 0.45)))
    : Math.max(22, Math.min(64, Math.round(height * (kind === 'major' ? 0.36 : 0.42)), narrow ? Math.round(room * 0.9) : 64));
  const word = kind === 'major' ? t('major', 'Major') : t('minor', 'Minor');
  return (
    <View style={[{ height: height + 6 }, style, !!dim && { opacity: DIM }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={[StyleSheet.absoluteFill, { top: 6, borderRadius: radius.lg, backgroundColor: lip }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${word} −${value.toFixed(1)}, ${count}`}
        accessibilityHint={dim || undefined}
        disabled={disabled}
        onPress={() => {
          Haptics.impactAsync(kind === 'major' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium);
          onTap();
        }}
        style={({ pressed }) => [
          styles.key,
          { height, backgroundColor: fill, opacity: disabled && !dim ? 0.4 : 1, transform: [{ translateY: pressed && !disabled ? 5 : 0 }] },
          narrow && !tight && { paddingTop: padTop },
          tight && (ringLeft ? { paddingLeft: ring + 12 } : { paddingRight: ring + 12 }),
        ]}
      >
        {noLabel ? null : <Txt v="overline" color={fg} style={{ letterSpacing: 2 }}>{word}</Txt>}
        <Txt v="scoreHero" color={fg} style={{ fontSize: big, lineHeight: big }}>{'−' + value.toFixed(1)}</Txt>
        {onUndo ? null : (
          <View style={[styles.count, (countLeft ?? side === 'hong') ? { left: 8 } : { right: 8 }, { backgroundColor: c.ground }, height < 120 && { top: 6, minWidth: 24, height: 24 }]}>
            <Txt v="scoreMd" style={{ fontSize: height < 120 ? 14 : 18, lineHeight: height < 120 ? 16 : 20 }}>{count}</Txt>
          </View>
        )}
      </Pressable>
      {onUndo ? (() => {
        const d = ring;
        const off = count === 0 || !!undoDisabled;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('undo', 'Undo')} ${word} −${value.toFixed(1)}, ${count}`}
            accessibilityHint={dim || undefined}
            disabled={off}
            hitSlop={6}
            onPress={() => { Haptics.selectionAsync(); onUndo(); }}
            style={({ pressed }) => [styles.undo, { width: d, height: d, borderRadius: d / 2, top: tight ? Math.max(4, Math.round((height - d) / 2)) : small ? 6 : 10, backgroundColor: c.ground, borderColor: '#ffffff', opacity: pressed ? 0.7 : 1 },
              (countLeft ?? side === 'hong') ? { left: 8 } : { right: 8 }]}
          >
            <View style={{ position: 'absolute', top: 2, left: 2, opacity: count ? 0.9 : 0.35 }}><Icon name="undo" size={small ? 11 : 13} color={c.ink} /></View>
            <Txt v="scoreMd" style={{ fontSize: small ? 18 : 22, lineHeight: small ? 20 : 26 }}>{count}</Txt>
          </Pressable>
        );
      })() : null}
    </View>
  );
}

/** −/+ control for one Presentation criterion (tenths). First tap on an empty value lands on max. */
export function CriterionStepper({ side, value, min, max, disabled, onChange, compact }: {
  side: KeySide; value: number | null; min: number; max: number; disabled?: boolean; onChange: (tenths: number) => void; compact?: boolean;
}) {
  const { c } = useTheme();
  const btn = compact ? 44 : 48;
  const chip = side === 'hong' ? c.hong : c.chung;
  const chipFg = '#ffffff';
  const change = (dir: -1 | 1) => {
    Haptics.selectionAsync();
    if (value == null) return onChange(dir < 0 ? max - 1 : max);
    onChange(Math.min(max, Math.max(min, value + dir)));
  };
  return (
    <View style={[styles.stepper, { backgroundColor: c.surfaceRaised, borderColor: c.hairline }]}>
      <StepBtn icon="minus" size={btn} disabled={disabled || (value != null && value <= min)} onPress={() => change(-1)} label="Decrease" />
      <View style={[styles.value, { height: btn, backgroundColor: value == null ? 'transparent' : chip, borderColor: c.controlBorder, borderWidth: value == null ? 1.5 : 0, borderStyle: 'dashed' }]}>
        <Txt v="scoreLg" color={value == null ? 'inkMuted' : chipFg} style={{ fontSize: compact ? 24 : 28, lineHeight: compact ? 28 : 32 }}>{f1(value == null ? null : value / 10)}</Txt>
      </View>
      <StepBtn icon="plus" size={btn} disabled={disabled || (value != null && value >= max)} onPress={() => change(1)} label="Increase" />
    </View>
  );
}

/**
 * A criterion value the judge taps to open the number grid (as on the judge tablet manual).
 * `dim`: shut by the scoring phase; the reason, read out as the accessibility hint.
 */
export function ScoreChip({ side, value, disabled, dim, onPress, compact, dense, label }: {
  side: KeySide; value: number | null; disabled?: boolean; dim?: string | null; onPress: () => void; compact?: boolean; label: string;
  /** Lowest chip (PK on a phone in landscape, where three rows share little height). */
  dense?: boolean;
}) {
  const { c } = useTheme();
  const fill = side === 'hong' ? c.hong : c.chung;
  return (
    // Not picked yet: outlined 0.0. Picked: filled with the value.
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${value == null ? '–' : f1(value / 10)}`} accessibilityHint={dim || undefined} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.chip, { height: dense ? 34 : compact ? 44 : 52, backgroundColor: value == null ? 'transparent' : fill, borderWidth: 2, borderColor: fill, borderStyle: value == null ? 'dashed' : 'solid', opacity: dim ? DIM : disabled ? 0.55 : pressed ? 0.8 : 1, transform: [{ translateY: pressed ? 2 : 0 }] }]}>
      <Txt v="scoreLg" color={value == null ? (side === 'hong' ? 'hongText' : 'chungText') : '#ffffff'} style={{ fontSize: dense ? 20 : compact ? 24 : 28, lineHeight: dense ? 24 : compact ? 28 : 32, opacity: value == null ? 0.6 : 1 }}>{f1((value ?? 0) / 10)}</Txt>
    </Pressable>
  );
}

function StepBtn({ icon, size, disabled, onPress, label }: { icon: IconName; size: number; disabled?: boolean; onPress: () => void; label: string }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.stepBtn, { width: size, height: size, borderColor: c.controlBorder, backgroundColor: pressed ? c.surfaceSunken : c.surface, opacity: disabled ? 0.35 : 1 }]}>
      <Icon name={icon} size={22} />
    </Pressable>
  );
}

export function ScoreSummary({ accuracy, presentation, deduction, compact, align = 'start', labels: given, t = english }: { accuracy: number | null; presentation: number | null; deduction?: number; compact?: boolean; align?: 'start' | 'end'; labels?: [string, string]; t?: TextFn }) {
  const labels = given ?? [t('wl_acc_full', 'Accuracy'), t('wl_pres_full', 'Presentation')];
  const totalWord = t('wl_total_full', 'Total');
  const total = accuracy != null && presentation != null ? Math.max(0, accuracy + presentation - (deduction ?? 0)) : null;
  const v = compact ? 22 : 34;
  const part = (k: string, val: string, isTotal?: boolean) => (
    <View>
      <Txt v="overline" color="inkMuted" style={{ fontSize: 10 }}>{k}</Txt>
      <Txt v="scoreLg" color={isTotal ? 'goldText' : 'ink'} style={{ fontSize: isTotal ? v + 8 : v, lineHeight: isTotal ? v + 8 : v + 2 }}>{val}</Txt>
    </View>
  );
  return (
    <View style={[styles.summary, { justifyContent: align === 'end' ? 'flex-end' : 'flex-start' }]} accessibilityLabel={`${labels[0]} ${f1(accuracy)} + ${labels[1]} ${f1(presentation)} = ${totalWord} ${f1(total)}`}>
      {part(labels[0], f1(accuracy))}
      <Txt v="scoreMd" color="inkMuted">+</Txt>
      {part(labels[1], f1(presentation))}
      {deduction != null ? <><Txt v="scoreMd" color="inkMuted">−</Txt>{part(t('wl_taps_ded', 'Deduction'), f1(deduction))}</> : null}
      <Txt v="scoreMd" color="inkMuted">=</Txt>
      {part(totalWord, f1(total), true)}
    </View>
  );
}

export type SendState = 'incomplete' | 'ready' | 'confirm' | 'sending' | 'sent' | 'failed' | 'paused' | 'waiting' | 'afterStop';
/** Server text key and English fallback of each button state (portal screens/judge.js `buildSend`). */
const SEND: Record<SendState, { key: string; en: string; icon: IconName; off?: boolean }> = {
  incomplete: { key: 'set_all', en: 'Set every criterion to send', icon: 'pencil', off: true },
  ready: { key: 'wl_submit', en: 'Submit', icon: 'send' },
  confirm: { key: 'confirm', en: 'Confirm', icon: 'check' },
  sending: { key: 'wl_submitting', en: 'Submitting…', icon: 'refresh', off: true },
  sent: { key: 'wl_sent_btn', en: 'Submitted', icon: 'lock', off: true },
  // As the portal: the button stays Submit (to retry); SendNote says it failed and why.
  failed: { key: 'wl_submit', en: 'Submit', icon: 'alert' },
  paused: { key: 'wl_clk_PAUSED', en: 'Paused', icon: 'pause', off: true },
  waiting: { key: 'wl_wait_start', en: 'Waiting for the operator to start…', icon: 'clock', off: true },
  // Short on purpose (a landscape phone cuts long labels): the reason shows under it in SendNote.
  afterStop: { key: 'wl_submit', en: 'Submit', icon: 'clock', off: true },
};

export function SendButton({ state, label, detail, onPress, compact, style, t = english }: { state: SendState; label?: string; detail?: string | null; onPress?: () => void; compact?: boolean; style?: StyleProp<ViewStyle>; t?: TextFn }) {
  const { c } = useTheme();
  const s = SEND[state];
  const text = label ?? t(s.key, s.en);
  const look = {
    incomplete: { bg: c.surfaceRaised, fg: c.inkMuted, border: c.controlBorder, dashed: true },
    ready: { bg: c.gold, fg: c.onGold, border: c.gold, dashed: false },
    confirm: { bg: c.surface, fg: c.goldText, border: c.gold, dashed: false },
    sending: { bg: c.surfaceRaised, fg: c.inkMuted, border: c.surfaceRaised, dashed: false },
    sent: { bg: c.okSoft, fg: c.okText, border: c.ok, dashed: false },
    failed: { bg: c.alertSoft, fg: c.alertText, border: c.alert, dashed: false },
    paused: { bg: c.surfaceRaised, fg: c.inkMuted, border: c.controlBorder, dashed: true },
    waiting: { bg: c.surfaceRaised, fg: c.inkMuted, border: c.controlBorder, dashed: true },
    afterStop: { bg: c.surfaceRaised, fg: c.inkMuted, border: c.controlBorder, dashed: true },
  }[state];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ disabled: !!s.off }}
      disabled={s.off}
      onPress={() => {
        Haptics.notificationAsync(state === 'confirm' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.send,
        { minHeight: compact ? 56 : 64, backgroundColor: look.bg, borderColor: look.border, borderStyle: look.dashed ? 'dashed' : 'solid', transform: [{ translateY: pressed ? 2 : 0 }] },
        state === 'confirm' && { shadowColor: c.gold, shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
        style,
      ]}
    >
      {state === 'sending' ? <ActivityIndicator color={look.fg} /> : <Icon name={s.icon} size={22} color={look.fg} />}
      <Txt v="heading" color={look.fg} style={{ fontFamily: fonts.sansBold, fontSize: compact ? 16 : 18 }} numberOfLines={1}>{text}</Txt>
      {detail ? (
        <View style={[styles.detail, { borderLeftColor: look.fg }]}>
          <Txt v="scoreLg" color={look.fg} style={{ fontSize: compact ? 22 : 26, lineHeight: compact ? 24 : 28 }}>{detail}</Txt>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * The line under the Submit button, as the portal shows it: why Submit waits while the timer runs,
 * why a send failed, or (with `showSent`) the receipt. Wraps instead of cutting off on a phone.
 */
export function SendNote({ state, error, receipt, showSent, t = english, style }: {
  state: SendState; error?: string | null; receipt?: string | null; showSent?: boolean; t?: TextFn; style?: StyleProp<ViewStyle>;
}) {
  let text: string | null = null;
  let color: 'inkMuted' | 'alertText' | 'okText' = 'inkMuted';
  if (state === 'afterStop') text = t('wl_submit_after_stop', 'You can submit after the operator stops the timer.');
  else if (state === 'failed') {
    text = `${t('wl_sub_fail', 'Scores NOT submitted')}${error ? `: ${error}` : ''} · ${t('wl_sub_retry', 'Nothing was lost. Check the connection and press Submit again.')}`;
    color = 'alertText';
  } else if (state === 'sent' && showSent) {
    text = `${t('wl_sub_done', 'Scores submitted')}${receipt ? ` · ${receipt}` : ''}. ${t('lock_notice', LOCK_NOTICE)}`;
    color = 'okText';
  }
  if (!text) return null;
  return (
    <View style={[styles.note, style]} accessibilityRole={color === 'alertText' ? 'alert' : undefined}>
      <Txt v="caption" color={color} style={{ textAlign: 'center', fontSize: 12, lineHeight: 16 }}>{text}</Txt>
    </View>
  );
}

/** English fallback of `lock_notice`, shared with the confirm sheet so the key has one English text. */
export const LOCK_NOTICE = 'After sending, this tablet locks. Changes need the RIC and a written reason.';

/** Opacity of a part the scoring phase shuts (portal judge.css `.lock-acc` / `.lock-pres`: .3). */
export const DIM = 0.35;

/** A short message in place of the banner (the portal's toast), e.g. when a USB key is refused. */
export function useFlash(ms = 2500) {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const show = useCallback((s: string) => {
    setText(s);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setText(null), ms);
  }, [ms]);
  return [text, show] as const;
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: space[4], paddingBottom: 6 },
  key: { borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 2 },
  banner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], marginHorizontal: space[4], marginTop: space[2], paddingVertical: 10, paddingHorizontal: space[4], borderRadius: radius.md, borderWidth: 1.5 },
  undo: { position: 'absolute', borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  chip: { flex: 1, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: 10, minWidth: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 3, borderRadius: radius.pill, borderWidth: 1 },
  stepBtn: { borderRadius: radius.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  value: { flex: 1, minWidth: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  summary: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2] },
  send: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[3], paddingHorizontal: space[5], borderRadius: radius.md, borderWidth: 2 },
  detail: { borderLeftWidth: 1.5, paddingLeft: space[3] },
});

/**
 * Full-width notice under the match bar while the judge cannot score (paused by the operator). `bad`: a refused key.
 * `compact` (phone in landscape): a slimmer bar with smaller text (at most `lines` lines), so the long phase notices
 * leave room for the keys.
 */
export function LockBanner({ text, icon = 'pause', bad, compact, lines = 2 }: { text: string; icon?: IconName; bad?: boolean; compact?: boolean; lines?: number }) {
  const { c } = useTheme();
  const ok = icon === 'check' && !bad;
  const fg = bad ? c.alertText : ok ? c.okText : c.goldText;
  return (
    <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: bad ? c.alertSoft : ok ? c.okSoft : c.goldSoft, borderColor: bad ? c.alert : ok ? c.ok : c.gold },
      compact && { marginTop: 4, paddingVertical: 4, paddingHorizontal: space[3], borderWidth: 1 }]}>
      <Icon name={icon} size={compact ? 14 : 18} color={fg} />
      <Txt v="label" color={bad ? 'alertText' : ok ? 'okText' : 'goldText'} numberOfLines={compact ? lines : undefined}
        style={[{ flexShrink: 1 }, compact && { fontSize: 12, lineHeight: 15 }]}>{text}</Txt>
    </View>
  );
}
