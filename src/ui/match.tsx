import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLinkPill } from '@/device/network';
import type { Athlete, Side } from '@/core/types';
import { fill as english, type TextFn } from '@/live/textFn';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { flag } from './flag';
import { Icon, StatusPill, Txt, f1, type PillStatus } from './primitives';

export function MatchBar({ matchNo, ring, category, round, judgeNo, roleLabel, connection, compact, onHome, t = english }: {
  onHome?: () => void; matchNo?: string; ring?: string; category: string; round?: string; judgeNo?: number; roleLabel?: string; connection?: PillStatus; compact?: boolean;
  /** Server texts; screens without them keep the English. */
  t?: TextFn;
}) {
  const { c } = useTheme();
  // 'online' / 'sending' from a screen means "show this device's real link": Wired, Wi-Fi or Offline.
  const live = useLinkPill(connection === 'sending');
  const pill = connection === 'online' || connection === 'sending' ? live : connection;
  const narrow = useWindowDimensions().width < 560;
  const leftEl = (
      <View style={[styles.side, { justifyContent: 'flex-start' }, compact && { flexGrow: 0 }]}>
        {onHome ? (
          <Pressable onPress={onHome} accessibilityRole="button" accessibilityLabel="Back to role menu" hitSlop={8}
            style={({ pressed }) => ({ minWidth: 44, height: 44, paddingHorizontal: compact ? 0 : 12, flexDirection: 'row', gap: 6, borderRadius: 22, borderWidth: compact ? 0 : 1, borderColor: c.hairline, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.surfaceRaised : 'transparent' })}>
            <Icon name="menu" size={20} color={c.ink} />
            {!compact ? <Txt v="label">Menu</Txt> : null}
          </Pressable>
        ) : null}
        {matchNo ? <Txt v="scoreMd" style={{ fontSize: compact ? 22 : 28, lineHeight: compact ? 26 : 32 }}>{matchNo}</Txt> : null}
        {ring ? <Txt v="caption" color="inkMuted">{ring}</Txt> : null}
      </View>
  );
  // The full category, wrapping when long (never cut), with the round under it on a phone. It fills
  // its box (a fit-content text box on Android cuts the last word).
  const centerEl = (
      <View style={[styles.center, narrow ? { alignSelf: 'stretch' } : { flex: compact ? 1 : 2, minWidth: 0 }]}>
        <Txt v={compact ? 'label' : 'heading'} style={{ textAlign: 'center', alignSelf: 'stretch' }}>{category}</Txt>
        {round && compact ? <Txt v="caption" color="inkMuted" style={{ textAlign: 'center', fontSize: 12, lineHeight: 15, alignSelf: 'stretch' }}>{round}</Txt> : null}
      </View>
  );
  const rightEl = (
      <View style={[styles.side, { justifyContent: 'flex-end' }, compact && { flexGrow: 0 }]}>
        {round && !compact ? <Txt v="caption" color="inkMuted">{round}</Txt> : null}
        {judgeNo != null ? (
          <View style={styles.judge}>
            <Txt v="overline" color="inkMuted">{roleLabel ?? t('role_JUDGE', 'Judge')}</Txt>
            <Txt v="scoreMd" color="goldText" style={{ fontSize: compact ? 22 : 26 }}>{judgeNo}</Txt>
          </View>
        ) : roleLabel && !compact ? <Txt v="overline" color="inkMuted">{roleLabel}</Txt> : null}
        {pill ? <StatusPill status={pill} compact={compact} /> : null}
      </View>
  );
  const barStyle = [styles.bar, { minHeight: compact ? 48 : 64, paddingVertical: 4, backgroundColor: c.surface, borderBottomColor: c.hairline, paddingHorizontal: compact ? space[4] : space[5] }];
  // A phone in portrait: menu, game and link on the first row, the category on its own row under them.
  if (narrow) {
    return (
      <View style={[barStyle, { flexDirection: 'column', alignItems: 'stretch', gap: 2 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>{leftEl}{rightEl}</View>
        {centerEl}
      </View>
    );
  }
  return <View style={barStyle}>{leftEl}{centerEl}{rightEl}</View>;
}

/**
 * The judge's form clock. `over`: past form time + allowance, drawn red. `limit` ("Form time 1:30 ·
 * +10 s allowance") is a small line under it, left out on a compact (phone) layout where it would not fit.
 */
export function FormClock({ time, form, formNo = 1, formCount = 1, compact, running, over, limit, t = english }: {
  time: string; form: string; formNo?: number; formCount?: number; compact?: boolean; running?: boolean; over?: boolean; limit?: string; t?: TextFn;
}) {
  return (
    <View style={{ alignItems: 'center', minWidth: compact ? 100 : 150 }}>
      <Txt v="scoreHero" color={over ? 'alertText' : running ? 'goldText' : 'ink'} style={compact ? { fontSize: 34, lineHeight: 34 } : null} accessibilityRole="timer">{time}</Txt>
      <Txt v="overline" style={{ fontSize: compact ? 10 : 13, letterSpacing: 2 }}>{form}</Txt>
      {!compact ? <Txt v="overline" color="inkMuted">{formCount > 1 ? t('form_of', 'Form {n} of {m}', { n: formNo, m: formCount }) : t('wl_form_n', 'Form {n}', { n: formNo })}</Txt> : null}
      {!compact && limit ? <Txt v="caption" color="inkMuted" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>{limit}</Txt> : null}
    </View>
  );
}

export function mmss(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** Athlete identity with the judge's own running Accuracy / Presentation / Total. Hong mirrors Chung. */
export function AthletePlate({ side, athlete, tag, accuracy, presentation, compact, showScores = true, mirror: mirrorProp, note, t = english }: {
  side: Side | 'solo'; athlete: Athlete; tag?: string; accuracy?: number | null; presentation?: number | null; compact?: boolean; showScores?: boolean; t?: TextFn;
  /** Shown instead of the scores (e.g. 'Out of this form'). */
  note?: string;
  /** Lay out right-to-left (the plate sits on the right of the screen). Defaults to Hong. */
  mirror?: boolean;
}) {
  const { c } = useTheme();
  // Cut-off ('solo') is a single athlete in blue; red appears only in PK.
  const bg = side === 'hong' ? c.hongSoft : c.chungSoft;
  const tagBg = side === 'hong' ? c.hong : c.chung;
  const tagFg = '#ffffff';
  const total = accuracy != null && presentation != null ? accuracy + presentation : null;
  const mirror = mirrorProp ?? side === 'hong';
  // A narrow plate (PK on a tablet in portrait) puts the scores under the name, so the name and
  // team keep their room instead of running into the score cells.
  const [width, setWidth] = useState(0);
  const stack = showScores && !note && !compact && width > 0 && width < 380;
  // Compact (phone in landscape): the total with a small accuracy / presentation line under it, so
  // the name and team keep their room and are never cut.
  const scores = note ? <Txt v="label" color="inkMuted">{note}</Txt> : showScores ? (
    <View style={[styles.scores, mirror && { flexDirection: 'row-reverse' }]}>
      {compact ? null : <Cell k={t('wl_acc_short', 'ACC')} v={f1(accuracy)} />}
      {compact ? null : <Cell k={t('wl_pres_short', 'PRES')} v={f1(presentation)} />}
      <View style={{ alignItems: 'center' }}>
        <Cell k={t('wl_total_full', 'Total')} v={f1(total)} total compact={compact} />
        {compact ? <Txt v="caption" color="inkMuted" style={{ fontSize: 10, lineHeight: 13 }}>{t('wl_acc_short', 'ACC')} {f1(accuracy)} · {t('wl_pres_short', 'PRES')} {f1(presentation)}</Txt> : null}
      </View>
    </View>
  ) : null;
  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      style={[styles.plate, { backgroundColor: bg, flexDirection: stack ? 'column' : mirror ? 'row-reverse' : 'row', paddingVertical: compact ? 4 : space[3] },
        stack && { alignItems: mirror ? 'flex-end' : 'flex-start', gap: space[1] }]}>
      <View style={[{ minWidth: 0, alignItems: mirror ? 'flex-end' : 'flex-start', gap: 2 }, stack ? { alignSelf: 'stretch' } : { flex: 1 }]}>
        <View style={{ flexDirection: mirror ? 'row-reverse' : 'row', alignItems: 'center', gap: space[2], alignSelf: 'stretch' }}>
          <View style={[styles.tag, { backgroundColor: tagBg }]}>
            <Txt v="overline" color={tagFg} style={{ fontSize: 10 }}>{(tag ?? (side === 'solo' ? t('corner_SOLO', 'Athlete') : side === 'chung' ? t('corner_BLUE', 'Chung') : t('corner_RED', 'Hong'))).toUpperCase()}</Txt>
          </View>
          {flag(athlete.nat) ? <Txt style={{ fontSize: compact ? 16 : 22, lineHeight: compact ? 20 : 26 }}>{flag(athlete.nat)}</Txt> : null}
          {/* Fills the rest of the row (a fit-content row cut its last word on Android). */}
          <Txt v="overline" color="inkMuted" style={{ fontSize: compact ? 10 : 12, flex: 1, textAlign: mirror ? 'right' : 'left' }}>{athlete.nat}</Txt>
        </View>
        <Txt v="title" style={{ textTransform: 'uppercase', fontSize: compact ? 14 : 21, lineHeight: compact ? 17 : 26, textAlign: mirror ? 'right' : 'left' }}>{athlete.name}</Txt>
        {athlete.members?.length && !compact ? <Txt v="caption" color="inkMuted" style={{ textAlign: mirror ? 'right' : 'left' }}>{athlete.members.join(' · ')}</Txt> : null}
      </View>
      {scores}
    </View>
  );
}

function Cell({ k, v, total, compact }: { k: string; v: string; total?: boolean; compact?: boolean }) {
  return (
    <View style={{ alignItems: 'center', minWidth: compact ? 32 : 40 }}>
      <Txt v="overline" color="inkMuted" style={{ fontSize: compact ? 9 : 11 }}>{k}</Txt>
      <Txt v={total ? 'scoreXl' : 'scoreLg'} color={total ? 'goldText' : 'ink'} style={compact ? { fontSize: total ? 26 : 19, lineHeight: total ? 26 : 22 } : total ? { fontSize: 38, lineHeight: 40 } : { fontSize: 28, lineHeight: 32 }}>{v}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, gap: space[3] },
  // Sides keep their content (menu, game no., ring / round, judge, link); a long category line
  // wraps in the middle instead of squashing them.
  side: { flexGrow: 1, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  center: { alignItems: 'center', justifyContent: 'center' },
  judge: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  plate: { borderRadius: radius.md, paddingHorizontal: space[4], alignItems: 'center', gap: space[3], minWidth: 0 },
  tag: { height: 20, paddingHorizontal: 7, borderRadius: radius.sm, justifyContent: 'center' },
  scores: { flexDirection: 'row', alignItems: 'flex-end', gap: space[3] },
});
