// The top of every judge screen, as on the portal (parts/topbar.php and the athlete bar of
// screens/judge.php): ring and game, the full category and round, the judge's seat and the
// online / offline state; then the athlete with the judge's own running total and the form clock.
// Nothing here is cut short: long category lines and athlete names wrap.
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLive } from '@/live';
import type { JudgeView, PlateAthlete } from '@/live/judgeView';
import type { ClockView } from '@/live/clock';
import type { TextFn } from '@/live/textFn';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { flag } from '@/ui/flag';
import { Icon, Txt } from '@/ui/primitives';

const hms = (ms: number) => (ms ? new Date(ms).toTimeString().slice(0, 8) : '');

/** "Cut-off" / "Head-to-head" after the round name, as on the portal's top bar. */
export function roundLine(v: Pick<JudgeView, 'round' | 'mode'>, t: TextFn) {
  const kind = v.mode === 'pk' ? t('wl_head2head', 'Head-to-head') : v.mode === 'cutoff' || v.mode === 'freestyle' ? t('wl_cutoff', 'Cut-off') : '';
  return [v.round, kind].filter(Boolean).join(' · ');
}

/** Online / offline, always on the screen (never only in the menu). */
export function ConnBadge({ conn, t, compact }: { conn: boolean; t: TextFn; compact?: boolean }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="text" accessibilityLiveRegion="polite"
      style={[styles.conn, compact && { paddingHorizontal: 8, gap: 5, height: 26 }, { backgroundColor: conn ? c.okSoft : c.alertSoft }]}>
      <View style={[styles.dot, { backgroundColor: conn ? c.ok : c.alert }]} />
      <Txt v="caption" color={conn ? 'okText' : 'alertText'} style={{ fontSize: compact ? 12 : 13, lineHeight: 16, fontWeight: '700' }}>
        {conn ? t('hb_online', 'Online') : t('hb_offline', 'Offline')}
      </Txt>
    </View>
  );
}

export function JudgeTopBar({ v, t, onHome }: { v: JudgeView; t: TextFn; onHome: () => void }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const live = useLive();
  // Wide enough (phone in landscape, tablet): one row with the category in the middle. Otherwise
  // the category and round take their own row under ring / game / seat.
  const oneRow = width >= 640;
  const big = width >= 900;
  const narrow = width < 420; // phone in portrait: tighter row so ring, game, seat and status all fit
  // Phone in landscape: ring over game and seat over status, leaving the middle to the category.
  const stack = oneRow && !big;
  const small = narrow || stack;
  const cat = v.category || t('wl_no_game', 'No game on this ring');
  const round = roundLine(v, t);
  const ctx = (
    <View style={[styles.ctx, oneRow ? { flex: 1, minWidth: 0 } : { alignSelf: 'stretch' }]}>
      <Txt v="label" style={{ textAlign: 'center', fontSize: big ? 17 : 15, lineHeight: big ? 22 : 19 }}>{cat}</Txt>
      {round ? <Txt v="caption" color="inkMuted" style={{ textAlign: 'center', fontSize: 12, lineHeight: 16 }}>{round}</Txt> : null}
    </View>
  );
  const left = (
    <View style={styles.left}>
      <Pressable onPress={onHome} accessibilityRole="button" accessibilityLabel={t('wl_menu', 'Menu')} hitSlop={8}
        style={({ pressed }) => [styles.menu, narrow && { width: 36 }, { backgroundColor: pressed ? c.surfaceRaised : 'transparent' }]}>
        <Icon name="menu" size={22} color={c.ink} />
      </Pressable>
      {/* One text for ring and game (one line, or two when stacked): no fit-content row to measure. */}
      <Txt v="title" style={[styles.big, small && styles.bigN, { marginLeft: 6 }]}>
        {v.ring ? t('wl_tab_ring', 'Ring {ring}', { ring: v.ring }) : ''}
        {v.ring && v.gameNo ? (stack ? '\n' : '  ') : ''}
        {v.gameNo ? <Txt v="title" color="goldText" style={[styles.big, small && styles.bigN]}>{`${t('game', 'Game')} ${v.gameNo}`}</Txt> : null}
      </Txt>
    </View>
  );
  const right = (
    <View style={[styles.right, stack && { flexDirection: 'column', alignItems: 'flex-end', gap: 4 }]}>
      {v.seat != null ? (
        <View style={[styles.seat, { borderColor: c.hairline, backgroundColor: c.surfaceRaised }, small && { paddingHorizontal: 6, paddingVertical: 0 }]}>
          <Txt v="overline" color="inkMuted" style={{ fontSize: small ? 9 : 11, letterSpacing: small ? 0.5 : 1.1 }}>{t('role_JUDGE', 'Judge')}</Txt>
          <Txt v="title" color="goldText" style={{ fontSize: small ? 16 : 18, lineHeight: small ? 20 : 22 }}>{v.seat}</Txt>
        </View>
      ) : null}
      <ConnBadge conn={v.conn} t={t} compact={small} />
    </View>
  );
  return (
    <View>
      <View style={[styles.bar, { backgroundColor: c.surface, borderBottomColor: c.hairline }]}>
        {oneRow ? <View style={styles.row}>{left}{ctx}{right}</View> : (
          <>
            <View style={[styles.row, { justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 4 }, narrow && { gap: 6 }]}>{left}{right}</View>
            {ctx}
          </>
        )}
      </View>
      {!v.conn ? (
        <View style={[styles.offbar, { backgroundColor: c.alertSoft, borderBottomColor: c.alert }]}>
          <Icon name="wifi-off" size={16} color={c.alertText} />
          <Txt v="caption" color="alertText" style={{ flex: 1, fontWeight: '700' }}>
            {t('offline_banner_staff', 'Offline · your scores are kept on this tablet.')}{live.lastSync ? ` · ${t('last_sync', 'Last sync')} ${hms(live.lastSync)}` : ''}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

interface SoloProps {
  athlete: PlateAthlete; total: number | null; parts: string | null; clock: ClockView;
  formName: string; formNo: number; formCount: number; badge?: string; t: TextFn;
}

/** The athlete being scored with this judge's running total, big. Name and team wrap, never cut. */
export function SoloCard({ athlete, total, parts, badge, t, compact }: Pick<SoloProps, 'athlete' | 'total' | 'parts' | 'badge' | 't'> & { compact?: boolean }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const big = width >= 900 && !compact;
  const totalTxt = total == null ? '–.–' : (Math.round(total * 10) / 10).toFixed(1);
  const fl = flag(athlete.nat);
  return (
    <View style={[styles.card, { backgroundColor: c.chungSoft, borderColor: c.chung }, compact && { paddingVertical: 6, paddingHorizontal: space[3] }]}>
      <View style={{ flex: 1, minWidth: 0, gap: compact ? 0 : 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Txt v="overline" color="chungText" style={{ fontSize: compact ? 10 : 11 }}>{t('corner_SOLO', 'Athlete')}</Txt>
          {badge ? <Txt v="overline" color="goldText" style={{ fontSize: compact ? 10 : 11 }}>· {badge}</Txt> : null}
        </View>
        <Txt v="title" style={{ textTransform: 'uppercase', fontSize: compact ? 16 : big ? 26 : 20, lineHeight: compact ? 20 : big ? 31 : 25 }}>{athlete.name}</Txt>
        {athlete.nat ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {fl ? <Txt style={{ fontSize: compact ? 13 : 16, lineHeight: compact ? 16 : 20 }}>{fl}</Txt> : null}
            <Txt v="caption" color="inkMuted" style={[{ flex: 1 }, compact && { fontSize: 12, lineHeight: 15 }]}>{athlete.nat}</Txt>
          </View>
        ) : null}
        {athlete.members?.length ? <Txt v="caption" color="inkMuted" style={compact ? { fontSize: 12, lineHeight: 15 } : null}>{athlete.members.join(' · ')}</Txt> : null}
        {/* Compact: the part totals sit under the name, leaving the right side to the big total. */}
        {compact && parts ? <Txt v="caption" color="inkMuted" style={{ fontSize: 11, lineHeight: 14 }}>{parts}</Txt> : null}
      </View>
      <View style={{ alignItems: 'flex-end', justifyContent: 'center', flexShrink: 0 }}>
        <Txt v="scoreXl" color="goldText" accessibilityLabel={`${t('wl_total_full', 'Total')} ${totalTxt}`}
          style={{ fontSize: compact ? 34 : big ? 52 : 42, lineHeight: compact ? 36 : big ? 54 : 44 }}>{totalTxt}</Txt>
        {!compact && parts ? <Txt v="caption" color="inkMuted" style={{ fontSize: 12, lineHeight: 16 }}>{parts}</Txt> : null}
      </View>
    </View>
  );
}

/** The form clock: time, state and form time, form name and number (as the portal's clock block). */
export function SoloClock({ clock, formName, formNo, formCount, t, compact }: Pick<SoloProps, 'clock' | 'formName' | 'formNo' | 'formCount' | 't'> & { compact?: boolean }) {
  const { width } = useWindowDimensions();
  const big = width >= 900 && !compact;
  const lines = [
    [clock.label, clock.limit].filter(Boolean).join(' · '),
    [formName, t('wl_form_x_of', 'form {n}/{m}', { n: formNo, m: formCount })].filter(Boolean).join(' · '),
  ].filter(Boolean);
  const time = (
    <Txt v="scoreHero" color={clock.over ? 'alertText' : clock.isBreak ? 'chungText' : 'goldText'} accessibilityRole="timer"
      style={{ fontSize: compact ? 30 : big ? 60 : 50, lineHeight: compact ? 32 : big ? 62 : 52 }}>{clock.text}</Txt>
  );
  // Compact (phone in landscape): time on the left, the two lines beside it.
  if (compact) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        {time}
        <View style={{ flex: 1, minWidth: 0 }}>
          {lines.map((l) => <Txt key={l} v="overline" color="inkMuted" style={{ fontSize: 10, lineHeight: 13 }}>{l}</Txt>)}
        </View>
      </View>
    );
  }
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      {time}
      {lines.map((l) => <Txt key={l} v="overline" color="inkMuted" style={{ fontSize: big ? 12 : 11, lineHeight: big ? 16 : 14, textAlign: 'center' }}>{l}</Txt>)}
    </View>
  );
}

/**
 * Athlete card and clock above the scoring (phone in portrait, tablet): side by side when the
 * screen is wide, the clock under the card otherwise. A phone in landscape places the two pieces
 * itself, at the top of each scoring column, so the keys keep their height.
 */
export function SoloHead(p: SoloProps & { compact?: boolean }) {
  const { width, height } = useWindowDimensions();
  // Compact (phone in landscape): one low row, card and clock side by side.
  const side = p.compact || (width >= 700 && width > height);
  return (
    <View style={[styles.head, side && { flexDirection: 'row', alignItems: 'stretch' }, p.compact && { paddingTop: 6, gap: space[3] }]}>
      <View style={side ? { flex: 1, minWidth: 0 } : null}><SoloCard {...p} /></View>
      <View style={side ? { width: p.compact ? 230 : 300, justifyContent: 'center' } : null}><SoloClock {...p} /></View>
    </View>
  );
}

/** "ACC 4.0 · PRES 0.0" under the total, with the sheet's short names when it has them. */
export function partsLine(labels: [string, string], acc: number | null, pres: number | null, ded?: number) {
  const n = (x: number | null) => (x == null ? '–.–' : (Math.round(x * 10) / 10).toFixed(1));
  return `${labels[0]} ${n(acc)} · ${labels[1]} ${n(pres)}${ded ? ` · −${ded.toFixed(1)}` : ''}`;
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: 1, paddingHorizontal: space[3], paddingVertical: 6, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  // No `gap` in these fit-content rows: Android Yoga sizes them without it and cuts the last word.
  left: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  right: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexShrink: 0 },
  menu: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  big: { fontSize: 19, lineHeight: 24 },
  bigN: { fontSize: 17, lineHeight: 22 },
  ctx: { alignItems: 'center', gap: 1, paddingVertical: 2 },
  seat: { flexDirection: 'row', alignItems: 'baseline', gap: 5, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 2 },
  conn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 10, borderRadius: 15 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  offbar: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4], paddingVertical: 6, borderBottomWidth: 1 },
  head: { paddingHorizontal: space[3], paddingTop: space[2], gap: space[2] },
  card: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[4], paddingVertical: space[3], gap: space[3] },
});
