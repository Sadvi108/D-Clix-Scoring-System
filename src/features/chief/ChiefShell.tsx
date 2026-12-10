// Chief referee pages (All rings, History, Rounds) share this frame: header with page tabs, the
// link status and an account menu (swap sides, language, change ring, sign out). Signed in through
// the API; other roles go to their own screen.
import { Redirect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLinkPill } from '@/device/network';
import { OrientationPicker, SidesButton } from '@/ui/DevicePrefs';
import { useFreeOrientation } from '@/hooks/useFreeOrientation';
import { session, texts, useLive, useSession, useTexts } from '@/live';
import { homeFor } from '@/live/routes';
import { ThemeProvider, useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { confirm } from '@/ui/confirm';
import { Button, Icon, StatusPill, Txt, type IconName } from '@/ui/primitives';

export type ChiefTab = 'rings' | 'history' | 'rounds' | 'day';
const TABS: { id: ChiefTab; key: string; en: string; icon: IconName; href: '/chief' | '/chief/history' | '/chief/rounds' | '/chief/day' }[] = [
  { id: 'rings', key: 'wl_tab_all', en: 'All rings', icon: 'menu', href: '/chief' },
  { id: 'history', key: 'wl_tab_hist', en: 'History', icon: 'list', href: '/chief/history' },
  { id: 'rounds', key: 'tab_rounds', en: 'Rounds', icon: 'award', href: '/chief/rounds' },
  { id: 'day', key: 'wl_tab_day', en: 'Day end', icon: 'check', href: '/chief/day' },
];
/** Chief-only pages: All rings and Day end. */
const CHIEF_ONLY: ChiefTab[] = ['rings', 'day'];

export function ChiefShell({ tab, children }: { tab: ChiefTab; children: ReactNode }) {
  const sess = useSession();
  if (sess.status === 'booting') {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator /></View>;
  }
  if (sess.status === 'signedOut' || !sess.profile) return <Redirect href="/sign-in" />;
  // The operator also has History and Rounds / Results (as in the portal); All rings is the chief's.
  const allowed = sess.profile.role === 'CHIEF' || (sess.profile.role === 'OPERATOR' && !CHIEF_ONLY.includes(tab));
  if (!allowed) return <Redirect href={homeFor(sess.profile)} />;
  return (
    <ThemeProvider name="daylight">
      <StatusBar style="dark" />
      <Frame tab={tab}>{children}</Frame>
    </ThemeProvider>
  );
}

function Frame({ tab, children }: { tab: ChiefTab; children: ReactNode }) {
  useFreeOrientation();
  const router = useRouter();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const link = useLinkPill();
  const p = useSession().profile;
  const [menu, setMenu] = useState(false);
  useTexts(); // draw again when the language changes
  const t = texts.t;
  const chief = p?.role === 'CHIEF';
  // Rounds waiting for the chief to confirm who goes through: a count on the Rounds tab (portal Dec 2026).
  const liveState = useLive().state;
  const pend = chief ? liveState?.pending?.count ?? 0 : 0;
  const nav = (
    <View style={[styles.nav, !wide && { paddingHorizontal: space[4], paddingBottom: space[2] }]} accessibilityRole="tablist">
      {TABS.filter((x) => chief || !CHIEF_ONLY.includes(x.id)).map((x) => {
        const on = x.id === tab;
        return (
          <Pressable key={x.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => router.dismissTo(x.href)}
            style={({ pressed }) => [styles.tab, { backgroundColor: on ? c.ink : pressed ? c.surfaceRaised : c.surface, borderColor: on ? c.ink : c.controlBorder }, !wide && { flex: 1 }]}>
            <Icon name={x.icon} size={16} color={on ? c.surface : c.ink} />
            <Txt v="label" color={on ? c.surface : x.id === 'rounds' && pend ? 'alertText' : 'ink'}>{t(x.key, x.en)}{x.id === 'rounds' && pend ? ` (${pend})` : ''}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground }} edges={['top', 'left', 'right']}>
      <View style={[styles.head, { backgroundColor: c.surface, borderBottomColor: c.hairline }]}>
        <View style={styles.bar}>
          <Pressable onPress={() => router.dismissTo(p?.ring ? (chief ? '/referee' : '/operator') : '/rings')} accessibilityRole="button" accessibilityLabel={t('tab_console', 'Ring desk')} hitSlop={8}
            style={({ pressed }) => [styles.round, { borderColor: c.hairline, backgroundColor: pressed ? c.surfaceRaised : 'transparent' }]}>
            <Icon name="menu" size={20} />
            {wide ? <Txt v="label">{t('tab_console', 'Ring desk')}</Txt> : null}
          </Pressable>
          <Txt v="title" style={{ fontSize: wide ? 22 : 18 }}>{chief ? t('role_CHIEF', 'RIC') : t('role_OPERATOR', 'Ring operator')}</Txt>
          {wide ? nav : <View style={{ flex: 1 }} />}
          <StatusPill status={link} compact={!wide} />
          <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={p?.name ?? t('signed_in_as', 'Signed in as')} hitSlop={6}
            style={({ pressed }) => [styles.avatar, { borderColor: c.controlBorder, backgroundColor: pressed ? c.surfaceRaised : c.surface }]}>
            <Icon name="user" size={20} color={c.ink} />
          </Pressable>
        </View>
        {!wide ? nav : null}
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingHorizontal: wide ? space[6] : space[4] }]} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      {menu ? <AccountMenu onClose={() => setMenu(false)} /> : null}
    </SafeAreaView>
  );
}

function AccountMenu({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { c } = useTheme();
  const p = useSession().profile;
  const tx = useTexts();
  const t = texts.t;
  const row = (label: string, right: ReactNode, sub?: string) => (
    <View style={[styles.row, { borderBottomColor: c.hairline }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="label">{label}</Txt>
        {sub ? <Txt v="caption" color="inkMuted">{sub}</Txt> : null}
      </View>
      {right}
    </View>
  );
  async function signOut() {
    const yes = await confirm({ title: t('wl_so_q', 'Sign out?'), message: t('wl_so_text', 'You will leave your ring and seat and need your PIN to sign in again. Send your scores first.'), ok: t('sign_out', 'Sign out'), cancel: t('cancel', 'Cancel') });
    if (!yes) return;
    onClose();
    await session.logout();
    router.replace('/sign-in');
  }
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]} onPress={onClose} accessibilityLabel={t('wl_close', 'Close')} />
      <SafeAreaView style={styles.menuWrap} pointerEvents="box-none">
        <View style={[styles.menu, { backgroundColor: c.surface, borderColor: c.hairline }]} accessibilityViewIsModal>
          <View style={[styles.row, { borderBottomColor: c.hairline }]}>
            <View style={[styles.avatar, { borderColor: c.gold, backgroundColor: c.goldSoft }]}><Icon name="user" size={20} color={c.goldText} /></View>
            <View style={{ flex: 1 }}>
              <Txt v="heading">{p?.name ?? t('role_CHIEF', 'RIC')}</Txt>
              <Txt v="caption" color="inkMuted">{p?.role ? t(`role_${p.role}`, p.role) : ''}{p?.ring ? ` · ${t('wl_tab_ring', 'Ring {ring}', { ring: p.ring })}` : ''}</Txt>
            </View>
          </View>
          {row(t('swap_short', 'Swap sides'), <SidesButton />, 'Which colour is on the left of this screen')}
          {row('Screen direction', <OrientationPicker />, 'Landscape by default')}
          {tx.languages.length >= 2 ? row(t('language', 'Language'), (
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: 230 }}>
              {tx.languages.map((l) => {
                const on = l.code === tx.lang;
                return (
                  <Pressable key={l.code} onPress={() => void texts.setLang(l.code)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                    style={[styles.chip, { borderColor: on ? c.ink : c.controlBorder, backgroundColor: on ? c.ink : 'transparent' }]}>
                    <Txt v="label" color={on ? c.surface : 'ink'} style={{ fontSize: 13 }}>{l.native}</Txt>
                  </Pressable>
                );
              })}
            </View>
          )) : null}
          {row(t('ring', 'Ring'), <Button label={t('wl_ring_seat', 'Ring / seat')} icon="chevron" variant="secondary" onPress={() => { onClose(); router.push('/rings'); }} />)}
          <Button label={t('sign_out', 'Sign out')} icon="signout" variant="danger" block onPress={() => void signOut()} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  head: { borderBottomWidth: 1 },
  bar: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4] },
  nav: { flexDirection: 'row', gap: 8, flex: 1 },
  tab: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  round: { minWidth: 44, height: 44, paddingHorizontal: 12, flexDirection: 'row', gap: 6, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  body: { paddingVertical: space[5], gap: space[4], width: '100%', maxWidth: 1180, alignSelf: 'center' },
  menuWrap: { position: 'absolute', top: 0, right: 0, left: 0, bottom: 0, alignItems: 'flex-end', padding: space[3] },
  menu: { width: '100%', maxWidth: 420, marginTop: 56, borderRadius: radius.lg, borderWidth: 1, padding: space[4], gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 56, borderBottomWidth: 1, paddingBottom: space[2] },
  chip: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
