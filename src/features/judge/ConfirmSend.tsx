// Send confirmation: the judge checks the totals before the score goes to the server. After sending the
// score is locked; only the chief referee can reopen it.
import { useEffect } from 'react';
import { View } from 'react-native';
import { KeypadCapture } from '@/device/keypad';
import { texts, useTexts } from '@/live';
import type { Side } from '@/live/judgeView';
import { space } from '@/theme/tokens';
import { Button, Txt, f1 } from '@/ui/primitives';
import { LOCK_NOTICE } from '@/ui/scoring';
import { CenterSheet } from '@/ui/sheet';
import type { JudgeModel } from './model';

export function ConfirmSend({ j }: { j: JudgeModel }) {
  useTexts();
  const t = texts.t;
  const v = j.view;
  // Presentation (and so Submit) shut again, or the whole screen locked: the question no longer applies.
  const shut = v.presLocked;
  const { confirming, cancelSend } = j;
  useEffect(() => { if (confirming && shut) cancelSend(); }, [confirming, shut, cancelSend]);
  if (!j.confirming || !j.sheet || shut) return null;
  const free = v.mode === 'freestyle';
  // Only the athletes this judge still scores (one may be out of the form or already sent).
  const sides = (['chung', 'hong'] as Side[]).filter((sd) => !!v[sd] && !v[sd]!.closed);
  const pk = sides.length > 1;
  const [first, second] = j.sheet.sections;
  const keys = first.keys ?? [];
  return (
    <CenterSheet title={t('wl_rev_title', 'Check your scores')} subtitle={`${t('game', 'Game')} ${v.gameNo} · ${v.formName}${v.formCount > 1 ? ` · ${t('form_of', 'Form {n} of {m}', { n: v.formNo, m: v.formCount })}` : ''}`} onClose={j.cancelSend} width={pk ? 620 : 460}
      footer={
        <View style={{ flexDirection: 'row', gap: space[3], justifyContent: 'flex-end' }}>
          <Button label={t('wl_rev_edit', 'Back to edit')} variant="secondary" onPress={j.cancelSend} />
          <Button label={t('wl_rev_send', 'Confirm and submit')} icon="send" onPress={j.confirmSend} style={{ minWidth: 160 }} />
        </View>
      }>
      <KeypadCapture onAction={(a) => { if (a.kind === 'send') j.confirmSend(); else if (a.kind === 'cancel') j.cancelSend(); }} />
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        {sides.map((sd) => {
          const side = v[sd];
          if (!side) return null;
          const cl = side.calc;
          return (
            <View key={sd} style={{ flex: 1, gap: 4 }}>
              <Txt v="label" color={v.chung && v.hong ? (sd === 'chung' ? 'chungText' : 'hongText') : 'chungText'} numberOfLines={1}>{side.athlete.name}</Txt>
              <Row k={first.label} v={f1(cl ? (free ? cl.techSum : cl.acc) : null)} />
              <Row k={second?.label ?? t('wl_pres_full', 'Presentation')} v={f1(cl?.ok ? (free ? cl.presSum : cl.pres) : null)} />
              {free && cl && cl.ded > 0 ? <Row k={t('wl_rev_dedct', 'Deductions')} v={`−${f1(cl.ded)}`} /> : null}
              {keys.filter((k) => (side.local.ded[k.code] ?? 0) > 0).map((k) => {
                const n = side.local.ded[k.code] ?? 0;
                return <Txt key={k.code} v="caption" color="inkMuted">{`${k.label} × ${n} (−${f1(n * Math.abs(k.value))})`}</Txt>;
              })}
              <Row k={t('wl_rev_total', 'Total')} v={f1(cl?.ok ? cl.tot : null)} strong />
            </View>
          );
        })}
      </View>
      <Txt v="caption" color="inkMuted">{t('lock_notice', LOCK_NOTICE)}</Txt>
    </CenterSheet>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <Txt v="caption" color="inkMuted">{k}</Txt>
      <Txt v="scoreMd" color={strong ? 'goldText' : 'ink'} style={{ fontSize: strong ? 24 : 18 }}>{v}</Txt>
    </View>
  );
}
