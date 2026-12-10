// Chief · Day end (portal Dec 2026, GET /day/report): what is still open per ring and round before the day
// can be closed, and the medal ceremony list (shared as text: print it or send it from the share sheet).
import { Share, StyleSheet, View } from 'react-native';
import { ChiefShell } from '@/features/chief/ChiefShell';
import { ToneTag } from '@/features/chief/ToneTag';
import { api, texts, useTexts } from '@/live';
import { dayView } from '@/live/dayView';
import { usePolled } from '@/live/usePolled';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { Notice } from '@/ui/console';
import { Button, Txt } from '@/ui/primitives';

export default function DayEnd() {
  return <ChiefShell tab="day"><Body /></ChiefShell>;
}

function Body() {
  const { c } = useTheme();
  useTexts();
  const t = texts.t;
  const { data, error } = usePolled(() => api.dayReport(), 10000, []);
  const v = data ? dayView(data, t) : null;
  return (
    <>
      <View style={{ gap: 2 }}>
        <Txt v="title" style={{ fontSize: 26 }}>{t('wl_day_title', 'End-of-day checklist')}</Txt>
        {v ? <Txt v="body" color={v.allClear ? 'okText' : 'alertText'}>{v.summary}</Txt> : null}
      </View>
      <Notice text={error && !data ? error : null} />
      {!v ? <Txt v="body" color="inkMuted">{error ? '' : t('wl_loading', 'Loading…')}</Txt> : (
        <>
          {v.checks.map((x) => (
            <View key={x.title} style={[styles.row, { backgroundColor: c.surface, borderColor: x.ok ? c.hairline : c.alert }]}>
              <Txt v="heading" color={x.ok ? 'okText' : 'alertText'} style={{ width: 28 }}>{x.ok ? '✔' : '⚠'}</Txt>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Txt v="label" style={{ fontSize: 16 }}>{x.title}</Txt>
                <Txt v="caption" color="inkMuted">{x.sub}</Txt>
              </View>
              <ToneTag label={x.ok ? t('wl_day_done', 'Done') : t('wl_day_opentag', 'Open')} tone={x.ok ? 'ok' : 'bad'} />
            </View>
          ))}
          <View style={[styles.head, { marginTop: space[3] }]}>
            <Txt v="heading" style={{ flex: 1 }}>{t('wl_med_title', 'Medal ceremony list')}</Txt>
            {v.medals.length ? <Button label={t('wl_med_print', 'Print')} icon="send" variant="secondary" onPress={() => void Share.share({ message: v.shareText, title: t('wl_med_title', 'Medal ceremony list') })} /> : null}
          </View>
          {v.medals.length === 0 ? <Txt v="body" color="inkMuted">{t('wl_med_none', 'No medals yet today.')}</Txt> : v.medals.map((m) => (
            <View key={m.head} style={[styles.row, { backgroundColor: c.surface, borderColor: c.hairline, flexDirection: 'column', alignItems: 'stretch' }]}>
              <Txt v="label">{m.head}</Txt>
              {m.lines.map((l, i) => <Txt key={i} v="body">{l}</Txt>)}
            </View>
          ))}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[4], borderRadius: radius.md, borderWidth: 1.5 },
});
