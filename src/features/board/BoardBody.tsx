// The venue board's screens (see src/live/boardScreen.ts): live clock, judges' boards, form and game
// results, a no-show / withdrawal message and the cut-off ranking. Big type for a TV across the hall.
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { BoardBody, BoardCard, BoardSide, Tone } from '@/live/boardScreen';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { Txt } from '@/ui/primitives';

export function BoardBodyView({ body, ring, swap }: { body: BoardBody; ring: string; swap: boolean }) {
  const { width, height } = useWindowDimensions();
  const big = width > 900;
  const wide = width > height;
  const flip = <T,>(xs: T[]) => (swap && xs.length > 1 ? [...xs].reverse() : xs);

  switch (body.kind) {
    case 'none':
      return (
        <View style={styles.center}>
          <Txt v="scoreHero" style={{ fontSize: big ? 64 : 40, lineHeight: big ? 68 : 44, textAlign: 'center' }}>D-Clix Scoring System</Txt>
          <Txt v="heading" color="inkMuted">Ring {ring} · waiting for the next game</Txt>
        </View>
      );
    case 'live': {
      const sides = flip(body.sides);
      const clock = <ClockBlock time={body.time} over={body.over} status={body.status} tone={body.tone} formLine={body.formLine} big={big} />;
      if (sides.length > 1 && wide) {
        return <View style={[styles.fill, { flexDirection: 'row' }]}><Plate s={sides[0]} big={big} />{clock}<Plate s={sides[1]} big={big} mirror /></View>;
      }
      return <View style={styles.fill}>{sides.map((s, i) => <Plate key={s.corner + s.name} s={s} big={big} mirror={i === 1} />)}{clock}</View>;
    }
    case 'boards':
      return (
        <View style={[styles.fill, { padding: space[4], gap: space[3] }]}>
          <View style={styles.rowBetween}>
            <Txt v="title">{body.formName}</Txt>
            {body.time ? <Txt v="scoreHero" style={{ fontSize: 44, lineHeight: 48 }}>{body.time}</Txt> : null}
          </View>
          <Cards cards={flip(body.cards)} wide={wide} />
        </View>
      );
    case 'solo':
      return (
        <View style={[styles.fill, { padding: space[4], gap: space[3] }]}>
          <View style={styles.rowBetween}>
            <View style={{ flexShrink: 1 }}>
              <Txt v="title" numberOfLines={2} style={{ fontSize: big ? 40 : 26, lineHeight: big ? 46 : 32, textTransform: 'uppercase' }}>{body.name}</Txt>
              {body.rank ? <Txt v="heading" color="inkMuted">{body.rank}</Txt> : null}
            </View>
            {body.final ? <Txt v="scoreHero" color="goldText" style={{ fontSize: big ? 96 : 60, lineHeight: big ? 100 : 64 }}>{body.final}</Txt> : null}
          </View>
          <Cards cards={body.cards} wide={wide} />
        </View>
      );
    case 'pkResult':
      return (
        <View style={[styles.fill, { padding: space[4], gap: space[3], flexDirection: wide ? 'row' : 'column' }]}>
          {flip(body.athletes).map((a) => (
            <View key={a.card.corner} style={{ flex: 1, gap: space[2], opacity: a.lose ? 0.55 : 1 }}>
              <Card card={a.card} />
              {a.perForm.length ? <Txt v="label" color="inkMuted">{a.perForm.join('   ')}</Txt> : null}
              {a.total ? <Txt v="scoreHero" color="goldText" style={{ fontSize: 56, lineHeight: 60 }}>{a.total}</Txt> : null}
            </View>
          ))}
        </View>
      );
    case 'other': {
      const sides = flip(body.sides);
      return <View style={[styles.fill, { flexDirection: sides.length > 1 && wide ? 'row' : 'column' }]}>{sides.map((s, i) => <Plate key={s.corner + s.name} s={s} big={big} mirror={i === 1} />)}</View>;
    }
    case 'formRes':
      return (
        <View style={[styles.fill, { padding: space[4], gap: space[3] }]}>
          <View style={styles.rowBetween}>
            <Txt v="title" style={{ flexShrink: 1 }}>{body.title}</Txt>
            {body.score ? <Txt v="scoreHero" color="goldText" style={{ fontSize: big ? 88 : 56, lineHeight: big ? 92 : 60 }}>{body.score}</Txt> : null}
          </View>
          <Cards cards={body.cards} wide={wide} />
          <View style={styles.rowBetween}>
            <Txt v="heading" color="inkMuted">{body.nextText}</Txt>
            {body.time ? <Txt v="scoreHero" style={{ fontSize: 44, lineHeight: 48 }}>{body.time}</Txt> : null}
          </View>
        </View>
      );
    case 'message':
      return (
        <View style={styles.center}>
          <Txt v="scoreHero" style={{ fontSize: big ? 64 : 40, lineHeight: big ? 68 : 44, textAlign: 'center', textTransform: 'uppercase' }}>{body.title}</Txt>
          <Txt v="heading" color="inkMuted" style={{ textAlign: 'center' }}>{body.sub}</Txt>
        </View>
      );
    case 'ranking':
      return <Ranking body={body} big={big} />;
  }
}

function Plate({ s, big, mirror }: { s: BoardSide; big: boolean; mirror?: boolean }) {
  const { c } = useTheme();
  const red = s.corner === 'RED';
  const solo = s.corner === 'SOLO';
  return (
    <View style={[styles.half, { backgroundColor: red ? c.hongSoft : c.chungSoft, alignItems: mirror ? 'flex-end' : 'flex-start', opacity: s.lose ? 0.55 : 1 }]}>
      <View style={{ flexDirection: mirror ? 'row-reverse' : 'row', gap: 8 }}>
        <View style={[styles.tag, { backgroundColor: s.win ? c.gold : red ? c.hong : c.chung }]}>
          <Txt v="overline" color={s.win ? 'onGold' : '#ffffff'}>{s.win ? 'WINNER' : solo ? 'ATHLETE' : (s.cornerLabel || s.corner).toUpperCase()}</Txt>
        </View>
      </View>
      <Txt v="title" numberOfLines={2} style={{ textTransform: 'uppercase', fontSize: big ? 40 : 26, lineHeight: big ? 46 : 32, textAlign: mirror ? 'right' : 'left' }}>{s.name}</Txt>
      {s.team ? <Txt v="heading" color="inkMuted">{s.team}</Txt> : null}
      {s.avg ? <Txt v="scoreHero" color="goldText" style={{ fontSize: big ? 80 : 52, lineHeight: big ? 84 : 56 }}>{s.avg}</Txt> : null}
      {s.detail ? <Txt v="label" color="inkMuted">{s.detail}</Txt> : null}
    </View>
  );
}

function ClockBlock({ time, over, status, tone, formLine, big }: { time: string; over: boolean; status: string; tone: Tone; formLine: string; big: boolean }) {
  const toneColor = tone === 'go' ? 'okText' : tone === 'stop' ? 'alertText' : tone === 'wait' ? 'goldText' : 'inkMuted';
  return (
    <View style={styles.clock}>
      {time ? <Txt v="scoreHero" color={over ? 'alertText' : 'ink'} style={{ fontSize: big ? 120 : 72, lineHeight: big ? 124 : 76 }}>{time}</Txt> : null}
      {status ? <Txt v="heading" color={toneColor} style={{ textAlign: 'center' }}>{status}</Txt> : null}
      {formLine ? <Txt v="label" color="inkMuted" style={{ textAlign: 'center' }}>{formLine}</Txt> : null}
    </View>
  );
}

function Cards({ cards, wide }: { cards: BoardCard[]; wide: boolean }) {
  return <View style={{ flexDirection: wide ? 'row' : 'column', gap: space[3] }}>{cards.map((cd, i) => <View key={i} style={wide ? { flex: 1 } : undefined}><Card card={cd} /></View>)}</View>;
}

function Card({ card }: { card: BoardCard }) {
  const { c } = useTheme();
  const tint = card.corner === 'RED' ? c.hongSoft : card.corner === 'BLUE' ? c.chungSoft : c.surface;
  const cell = (t: string, off: boolean, head = false) => (
    <Txt v={head ? 'overline' : 'scoreMd'} color={head ? 'inkMuted' : off ? 'inkMuted' : 'ink'} style={[head ? styles.headCell : styles.cell, off && { textDecorationLine: 'line-through' }]}>{t}</Txt>
  );
  return (
    <View style={[styles.card, { backgroundColor: tint, borderColor: card.win ? c.gold : c.hairline, borderWidth: card.win ? 2 : 1 }]}>
      <Txt v="heading" numberOfLines={1} style={{ textTransform: 'uppercase' }}>{card.title}</Txt>
      {card.sub ? <Txt v="label" color="inkMuted" numberOfLines={1}>{card.sub}</Txt> : null}
      <View style={styles.trow}>{cell('J', false, true)}{cell(card.accHead, false, true)}{cell('PRES', false, true)}</View>
      {card.judges.map((j) => <View key={j.seat} style={[styles.trow, { borderTopWidth: 1, borderTopColor: c.hairline }]}>{cell(j.seat, false)}{cell(j.acc, j.accOff)}{cell(j.pres, j.presOff)}</View>)}
      <View style={[styles.trow, { borderTopWidth: 2, borderTopColor: c.hairline }]}>{cell('Avg', false, true)}{cell(card.aa, false)}{cell(card.ap, false)}</View>
      <View style={styles.rowBetween}>
        <Txt v="overline" color="inkMuted">Total</Txt>
        <Txt v="scoreHero" color="goldText" style={{ fontSize: 40, lineHeight: 44 }}>{card.tot}</Txt>
      </View>
    </View>
  );
}

function Ranking({ body, big }: { body: Extract<BoardBody, { kind: 'ranking' }>; big: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.fill, { padding: space[4], gap: space[2] }]}>
      <View style={styles.rowBetween}>
        <Txt v="title" style={{ fontSize: big ? 34 : 24 }}>{body.title}</Txt>
        <Txt v="label" color="inkMuted">{body.done}</Txt>
      </View>
      {body.rows.map((r, i) => (
        <View key={i} style={[styles.rk, { backgroundColor: r.latest ? c.goldSoft ?? c.surfaceRaised : c.surface, borderColor: r.top ? c.gold : c.hairline }]}>
          <Txt v="scoreMd" style={{ width: 48, fontSize: 26 }}>{r.rank}</Txt>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="heading" numberOfLines={1} style={{ textTransform: 'uppercase' }}>{r.name}</Txt>
            {r.team ? <Txt v="label" color="inkMuted" numberOfLines={1}>{r.team}</Txt> : null}
          </View>
          {r.qualified ? <Txt v="overline" color="okText">Qualified</Txt> : null}
          {r.state ? <Txt v="label" color="alertText">{r.state}</Txt> : null}
          {r.acc != null && r.pres != null ? (
            // Accuracy and presentation break a tie: shown small beside the total (portal Dec 2026).
            <View style={{ alignItems: 'flex-end' }}>
              <Txt v="caption" color="inkMuted">ACC {r.acc}</Txt>
              <Txt v="caption" color="inkMuted">PRES {r.pres}</Txt>
            </View>
          ) : null}
          {r.total ? <Txt v="scoreMd" color="goldText" style={{ fontSize: 28, minWidth: 90, textAlign: 'right' }}>{r.total}</Txt> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], padding: space[5] },
  half: { flex: 1, padding: space[6], gap: space[3], justifyContent: 'center' },
  tag: { height: 26, paddingHorizontal: 10, borderRadius: radius.sm, justifyContent: 'center' },
  clock: { alignItems: 'center', justifyContent: 'center', padding: space[4], gap: space[2], minWidth: 220 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  card: { borderRadius: radius.md, padding: space[3], gap: 4 },
  trow: { flexDirection: 'row', alignItems: 'center', minHeight: 34 },
  cell: { flex: 1, textAlign: 'center', fontSize: 22, lineHeight: 28 },
  headCell: { flex: 1, textAlign: 'center' },
  rk: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[3], paddingVertical: space[2], borderRadius: radius.sm, borderWidth: 1 },
});
