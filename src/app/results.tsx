// Ranking of one cut-off round from GET /rounds/{id}/results; the chief confirms the qualifiers
// (POST /rounds/{id}/qualify, confirmed) once every athlete is scored and no tie straddles the cut.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ChiefShell } from '@/features/chief/ChiefShell';
import { ActionSheet } from '@/features/console/ActionSheet';
import { FormsSheet, type Ask } from '@/features/console/sheets';
import { ToneTag } from '@/features/chief/ToneTag';
import { api, session, texts, useSession, useTexts } from '@/live';
import { resultsView } from '@/live/chiefView';
import { errorText } from '@/live/errorText';
import { usePolled } from '@/live/usePolled';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { confirm } from '@/ui/confirm';
import { Notice } from '@/ui/console';
import { Button, Panel, Txt } from '@/ui/primitives';
import { CenterSheet } from '@/ui/sheet';

export default function ResultsScreen() {
  return <ChiefShell tab="rounds"><Results /></ChiefShell>;
}

function Results() {
  useTexts();
  const t = texts.t;
  const router = useRouter();
  const { c } = useTheme();
  const role = useSession().profile?.role ?? 'OPERATOR';
  const { round } = useLocalSearchParams<{ round?: string }>();
  const roundId = Number(round);
  const valid = !!round && Number.isFinite(roundId);
  const { data, error, setData, reload } = usePolled(() => (valid ? api.roundResults(roundId) : Promise.resolve(null)), valid ? 5000 : 0, [roundId, valid]);
  const [busy, setBusy] = useState(false);
  // Set before the confirmation opens, so a double tap cannot send the final action twice.
  const busyRef = useRef(false);
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'alert' } | null>(null);
  const [settle, setSettle] = useState<number | null>(null);
  const [forms, setForms] = useState(false);
  const [asking, setAsking] = useState<Ask | null>(null);
  const back = <Button label={t('wl_res_back', '← Back to rounds')} variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/chief/rounds'))} />;
  if (!valid) return <>{back}<Txt v="body" color="inkMuted">Choose a round from the Rounds tab.</Txt></>;
  if (!data) return <>{back}<Notice text={error} />{error ? null : <Txt v="body" color="inkMuted">{t('wl_loading', 'Loading…')}</Txt>}</>;
  const v = resultsView(data, role, t);

  async function qualify() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const n = data!.qualifyCount ?? '';
      const yes = await confirm({
        title: t('wl_res_confirm_q', 'Confirm the qualifiers?'),
        message: data!.byFlight ? t('wl_res_confirm_text_flight', "{n} athletes will go through: the best of each flight. Then generate the next round's list in TMS (Generate List).", { n }) : t('wl_res_confirm_text', "The top {n} go through. Then generate the next round's list in TMS (Generate List).", { n }),
        ok: t('wl_res_confirm', 'Confirm qualifiers'), cancel: t('cancel', 'Cancel'),
      });
      if (!yes) return;
      setMsg(null);
      const r = await api.qualify(roundId);
      if (r.results) setData(r.results);
      setMsg({ text: t('wl_res_done', 'Qualifiers confirmed'), tone: 'ok' });
    } catch (e) {
      session.handleError(e);
      setMsg({ text: errorText(e, t), tone: 'alert' });
    } finally {
      busyRef.current = false;
      setBusy(false);
      // Drops a poll that started before the action and loads the server's state now.
      reload();
    }
  }

  /** Chief settles a tie from the ranking: place one athlete first, or order a rematch on a form. */
  async function settleTie(body: Parameters<typeof api.roundTie>[1], question: { title: string; message: string; ok: string }, done: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      setSettle(null);
      const yes = await confirm({ ...question, cancel: t('cancel', 'Cancel') });
      if (!yes) return;
      setMsg(null);
      const r = await api.roundTie(roundId, body);
      if (r.results) setData(r.results);
      setMsg({ text: done, tone: 'ok' });
    } catch (e) {
      session.handleError(e);
      setMsg({ text: errorText(e, t), tone: 'alert' });
    } finally {
      busyRef.current = false;
      setBusy(false);
      reload();
    }
  }
  // Chief: change the forms of the round (portal Dec 2026); the sheet only collects, `ask` confirms, `run` sends.
  const ask = (a: Ask) => { setForms(false); setTimeout(() => setAsking(a), 0); };
  const run = async (_label: string, fn: () => Promise<unknown>, done?: string | ((r: unknown) => string)) => {
    setBusy(true);
    try {
      const r = await fn();
      const text = typeof done === 'function' ? done(r) : done;
      setMsg(text ? { text, tone: 'ok' } : null);
    } catch (e) {
      session.handleError(e);
      setMsg({ text: errorText(e, t), tone: 'alert' });
    } finally {
      setBusy(false);
      reload();
    }
  };
  const me = settle == null ? null : data.rows.find((x) => x.entryId === settle) ?? null;
  const group = me ? data.rows.filter((x) => x.tie && x.rank === me.rank) : [];
  const canRematch = !!data.canRematch && (data.forms ?? []).length > 0 && !group.some((x) => x.rematch);

  const cell = (text: string, w: number | 'flex', opts: { bold?: boolean; muted?: boolean } = {}) => (
    <Txt v={opts.bold ? 'label' : 'body'} color={opts.muted ? 'inkMuted' : 'ink'} numberOfLines={1} style={w === 'flex' ? { flex: 1, minWidth: 140 } : { width: w, textAlign: 'right' }}>{text}</Txt>
  );
  return (
    <>
      <View style={styles.head}>
        {back}
        <View style={{ flex: 1, minWidth: 220 }}>
          <Txt v="title" style={{ fontSize: 24 }}>{v.title}</Txt>
          <Txt v="caption" color="inkMuted">{[v.sub, v.cut].filter(Boolean).join(' · ')}</Txt>
        </View>
      </View>
      {msg ? <Notice text={msg.text} tone={msg.tone} /> : null}
      {v.canForms ? <Button label={t('wl_rf_btn', 'Change round forms')} variant="secondary" disabled={busy} onPress={() => setForms(true)} style={{ alignSelf: 'flex-start' }} /> : null}
      {forms ? <FormsSheet v={{ gameId: null }} run={run} ask={ask} onClose={() => setForms(false)} mode="round" roundId={roundId} /> : null}
      {asking ? (
        <ActionSheet title={asking.title} text={asking.text} reason={asking.reason} reasonRequired={asking.reasonRequired} okLabel={asking.okLabel} danger={asking.danger}
          onClose={() => setAsking(null)} onConfirm={(reason) => { const a = asking; setAsking(null); a.go(reason); }} />
      ) : null}
      <Panel style={{ padding: 0, overflow: 'hidden' }}>
        <ScrollView horizontal contentContainerStyle={{ minWidth: '100%' }}>
          <View style={{ flex: 1, minWidth: 620 }}>
            <View style={[styles.tr, { backgroundColor: c.surfaceSunken }]}>
              {cell(v.rankLabel, 56, { muted: true })}<View style={{ width: space[3] }} />{cell(v.athleteLabel, 'flex', { muted: true })}
              {cell(v.totalLabel, 80, { muted: true })}{cell(v.partLabel, 70, { muted: true })}{cell(v.presLabel, 70, { muted: true })}<View style={{ width: 120 }} />
            </View>
            {v.rows.map((r) => (
              <View key={r.entryId} style={[styles.tr, { borderTopWidth: 1, borderTopColor: c.hairline }]}>
                <View style={{ width: 56, alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'flex-end', gap: 4 }}>
                  <Txt v={r.bold ? 'label' : 'body'}>{r.rank}</Txt>
                </View>
                <View style={{ width: space[3] }} />
                <View style={{ flex: 1, minWidth: 140 }}>
                  <Txt v={r.bold ? 'label' : 'body'} numberOfLines={1}>{r.name}</Txt>
                  {r.team ? <Txt v="caption" color="inkMuted" numberOfLines={1}>{r.team}</Txt> : null}
                  {r.rematch ? <Txt v="caption" color="goldText" numberOfLines={1}>{r.rematch}</Txt> : null}
                  {r.canSettle ? <View style={{ alignSelf: 'flex-start', marginTop: 4 }}><Button label={t('wl_res_settle', 'Settle tie')} variant="secondary" disabled={busy} onPress={() => setSettle(r.entryId)} /></View> : null}
                </View>
                {cell(r.total, 80, { bold: true })}{cell(r.part, 70)}{cell(r.presentation, 70)}
                <View style={{ width: 120, flexDirection: 'row', justifyContent: 'flex-end', gap: 4 }}>
                  {r.tie ? <ToneTag label={t('wl_tie', 'Tie')} tone="bad" /> : null}
                  {r.tag ? <ToneTag label={r.tag.label} tone={r.tag.tone} /> : null}
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      </Panel>
      {v.footer ? <Txt v="body" color={v.footer.tone === 'bad' ? 'alertText' : v.footer.tone === 'ok' ? 'okText' : 'inkMuted'}>{v.footer.text}</Txt> : null}
      {me ? (
        <CenterSheet title={`${t('wl_res_settle', 'Settle tie')} · ${t('wl_tie_rank', 'Rank {n}', { n: me.rank ?? '—' })}`} subtitle={t('wl_res_settle_sub', 'Needed only when the tie changes who goes through or who gets a medal. A rematch is scored on its own and the first score is kept.')} onClose={() => setSettle(null)}>
          {group.map((a) => (
            <Button key={a.entryId} label={[a.name, a.team].filter(Boolean).join(' · ')} variant="secondary" block disabled={busy}
              onPress={() => void settleTie({ choice: 'WINNER', entryId: a.entryId }, { title: t('wl_tie_win_q', 'Choose {name} as the winner?', { name: a.name }), message: t('wl_res_win_text', 'This athlete is placed before the others in the tie.'), ok: t('wl_tie_win_ok', 'Choose winner') }, t('wl_tie_win_done', 'Tie decided'))} />
          ))}
          {canRematch ? (
            <>
              <Txt v="overline" color="inkMuted" style={{ marginTop: space[2] }}>{t('wl_tie_rm_form', 'Form for the rematch')}</Txt>
              {(data.forms ?? []).map((f) => (
                <Button key={f.formNo} label={`${t('wl_form_n', 'Form {n}', { n: f.formNo })}${f.name ? ` · ${f.name}` : ''}`} variant="secondary" block disabled={busy}
                  onPress={() => void settleTie({ choice: 'REMATCH', entryId: me.entryId, formNo: f.formNo }, { title: t('wl_tie_rm_q', 'Order a rematch?'), message: t('wl_tie_rm_text', 'The tied athletes perform the chosen form again. Only the rematch score separates them; the first scores are kept. Their games return to the mat.'), ok: t('wl_tie_rm_ok', 'Order rematch') }, t('wl_tie_rm_done', 'Rematch ordered'))} />
              ))}
            </>
          ) : null}
          <Button label={t('cancel', 'Cancel')} variant="ghost" block onPress={() => setSettle(null)} />
        </CenterSheet>
      ) : null}
      {v.showConfirm ? <Button label={busy ? t('wl_loading', 'Loading…') : t('wl_res_confirm', 'Confirm qualifiers')} icon="check" size="lg" disabled={busy || !v.canConfirm} onPress={() => void qualify()} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], flexWrap: 'wrap' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3], minHeight: 48, gap: space[2], borderRadius: radius.sm },
});
