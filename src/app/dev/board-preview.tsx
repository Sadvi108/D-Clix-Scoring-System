// Dev only: the venue board's screens from sample feeds (no server). Pick one with the bar below.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { DisplayFeed, DisplayGame } from '@/api/types';
import { BoardBodyView } from '@/features/board/BoardBody';
import { texts } from '@/live';
import { buildBoardScreen } from '@/live/boardScreen';
import { ThemeProvider, useTheme } from '@/theme/ThemeContext';
import { Txt } from '@/ui/primitives';

const judges = [
  { seat: 1, acc: '3.7', pres: '5.7', total: '9.4', counted: true, accCounted: true, presCounted: true },
  { seat: 2, acc: '3.6', pres: '5.7', total: '9.3', counted: false, accCounted: false, presCounted: true },
  { seat: 3, acc: '4.0', pres: '6.0', total: '10.0', counted: false, accCounted: false, presCounted: false },
  { seat: 4, acc: '3.8', pres: '5.8', total: '9.6', counted: true, accCounted: true, presCounted: true },
  { seat: 5, acc: '3.9', pres: '5.6', total: '9.5', counted: true, accCounted: true, presCounted: true },
];
const pk: DisplayGame = {
  gameId: 'g-1', gameNo: 1, kind: 'PK', stage: 'SCORING_OPEN', formNo: 1, formCount: 1, roundName: 'Quarter Final',
  category: { event: 'POOMSAE MIXED PAIR', name: 'Mixed Paired', ageGroup: 'Cadet', gender: 'Mixed' },
  athletes: [{ corner: 'BLUE', entryId: 1, name: 'SAMPLE BLUE PAIR', team: 'TEAM BLUE' }, { corner: 'RED', entryId: 2, name: 'SAMPLE RED PAIR', team: 'TEAM RED' }],
  forms: [{ formNo: 1, name: 'Taegeuk 1' }],
  clock: { state: 'RUNNING', running: true, elapsedMs: 30000, remainingMs: 60000 },
};
const cut: DisplayGame = { ...pk, kind: 'CUTOFF', formCount: 2, roundName: 'Final', athletes: [{ corner: 'SOLO', entryId: 3, name: 'SAMPLE SOLO', team: 'TEAM SOLO' }], forms: [{ formNo: 1, name: 'Freestyle Poomsae' }, { formNo: 2, name: 'Form 3' }] };
const base: DisplayFeed = { ring: 'E', mode: 'AUTO', tournament: 'SAMPLE TOURNAMENT', current: pk, next: { gameNo: 2, label: 'NEXT A vs NEXT B' }, lastResult: null };
const SAMPLES: Record<string, DisplayFeed> = {
  live: { ...base, current: cut },
  boards: { ...base, current: { ...pk, scores: [{ formNo: 1, name: 'Taegeuk 1', athletes: [{ corner: 'BLUE', name: 'SAMPLE BLUE PAIR', average: '9.50', judges }, { corner: 'RED', name: 'SAMPLE RED PAIR', average: '9.40', judges }] }] } },
  break: { ...base, current: { ...cut, stage: 'ON_MAT', formNo: 2, clock: { state: 'BREAK', running: false, elapsedMs: 0, remainingMs: 90000, break: { kind: 'BETWEEN_FORMS', remainingMs: 25000 } } } },
  formres: { ...base, current: { ...cut, stage: 'ON_MAT', formNo: 2, clock: { state: 'BREAK', running: false, elapsedMs: 0, remainingMs: 90000, break: { kind: 'BETWEEN_FORMS', remainingMs: 25000 } }, released: { formNo: 1, name: 'Freestyle Poomsae', agoMs: 1000, athletes: [{ corner: 'SOLO', name: 'SAMPLE SOLO', average: '9.50', judges }] } } },
  result: { ...base, mode: 'RESULT', lastResult: { gameNo: 3, kind: 'CUTOFF', athletes: [{ corner: 'SOLO', name: 'SAMPLE SOLO', final: '9.45', rank: 2 }], forms: [{ formNo: 1, name: 'Freestyle Poomsae', athletes: [{ name: 'SAMPLE SOLO', judges }] }, { formNo: 2, name: 'Form 3', athletes: [{ name: 'SAMPLE SOLO', judges }] }] } },
  pkres: { ...base, mode: 'RESULT', lastResult: { gameNo: 1, kind: 'PK', winner: 'RED', athletes: [{ corner: 'BLUE', name: 'SAMPLE BLUE PAIR', final: '9.40' }, { corner: 'RED', name: 'SAMPLE RED PAIR', final: '9.55' }], forms: [{ formNo: 1, name: 'Taegeuk 1', athletes: [{ corner: 'BLUE', name: 'SAMPLE BLUE PAIR', judges }, { corner: 'RED', name: 'SAMPLE RED PAIR', judges }] }] } },
  outcome: { ...base, current: { ...cut, stage: 'ON_MAT', clock: { state: 'READY', running: false, elapsedMs: 0, remainingMs: 90000 } }, lastOutcome: { gameNo: 3, outcome: 'WITHDRAWN', agoMs: 500, athletes: [{ corner: 'SOLO', name: 'SAMPLE SOLO' }] } },
  ranking: { ...base, current: null, ranking: { gameNo: 7, status: 'FINAL', done: 7, total: 7, agoMs: 30000, rows: [{ rank: 1, name: 'FIRST', team: 'T1', total: '9.55', acc: '3.85', pres: '5.70' }, { rank: 2, name: 'SECOND', team: 'T2', total: '9.40', acc: '3.80', pres: '5.60', latest: true }, { rank: 3, name: 'THIRD', team: 'T3', total: '9.20' }, { rank: null, name: 'FOURTH', status: 'NO_SHOW' }] } },
};

export default function BoardPreview() {
  return <ThemeProvider name="arena"><Preview /></ThemeProvider>;
}

function Preview() {
  const { c } = useTheme();
  const [k, setK] = useState('boards');
  const sc = buildBoardScreen(SAMPLES[k], 0, undefined, texts.t);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground }}>
      <View style={{ padding: 12, borderBottomWidth: 1, borderBottomColor: c.hairline }}>
        <Txt v="title">{sc.header.category} · {sc.scene || sc.modeLabel}</Txt>
      </View>
      <BoardBodyView body={sc.body} ring={sc.header.ring} swap={false} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 8, backgroundColor: c.surface }}>
        {Object.keys(SAMPLES).map((name) => (
          <Pressable key={name} onPress={() => setK(name)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: name === k ? c.gold : c.surfaceRaised }}>
            <Txt v="label" color={name === k ? 'onGold' : 'ink'}>{name}</Txt>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}
