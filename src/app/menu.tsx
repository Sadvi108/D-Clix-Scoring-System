// Device tools reachable from sign-in: connection, live status, venue display and the setup screens
// that TMS manages for now. Work screens open after signing in with a PIN.
import { StatusBar } from 'expo-status-bar';
import { useRouter, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFreeOrientation } from '@/hooks/useFreeOrientation';
import { useLinkPill } from '@/device/network';
import { APP_NAME, texts, useSession, useTexts } from '@/live';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { DevicePrefs } from '@/ui/DevicePrefs';
import { Button, Icon, RuleBadge, StatusPill, Txt, type IconName } from '@/ui/primitives';

const TOOLS: { href: Href; icon: IconName; title: string; who: string; tag?: string }[] = [
  { href: '/sign-in', icon: 'user', title: 'Sign in', who: 'Judge, ring operator or chief referee: 6-digit PIN' },
  { href: '/scoreboard', icon: 'tv', title: 'Venue display', who: 'Scoreboard from a TV link key' },
  { href: '/connection', icon: 'cable', title: 'Device connection', who: 'Wired (USB-C) or Wi-Fi link, server address, USB keypad' },
  { href: '/ring-status', icon: 'list', title: 'Live status', who: 'Who is signed in, the ring state and the send queue' },
  { href: '/admin', icon: 'sliders', title: 'Competition setup', who: 'Rule sets, rounds, panel and devices', tag: 'Managed in TMS' },
];

/** The titles that have a server text (sign in, venue display); the others stay in English. */
const toolTitle = (title: string) => (title === 'Sign in' ? texts.t('signin_title', 'Sign in') : title === 'Venue display' ? texts.t('display', 'Venue display') : title);

export default function Menu() {
  useFreeOrientation();
  const router = useRouter();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const link = useLinkPill();
  const p = useSession().profile;
  useTexts(); // draw again when the language changes
  const t = texts.t;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground }} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={[styles.body, { padding: wide ? space[6] : space[4] }]}>
        <View style={styles.head}>
          <Button label="‹  Back" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <View style={{ flex: 1 }}>
            <Txt v="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontSize: 26 }}>{APP_NAME}</Txt>
            <Txt v="caption" color="inkMuted">{p ? `${t('signed_in_as', 'Signed in as')} ${p.name} · ${t(`role_${p.role}`, p.role)}${p.ring ? ` · ${t('wl_tab_ring', 'Ring {ring}', { ring: p.ring })}` : ''}` : t('j_NOSIGN', 'Not signed in')}</Txt>
          </View>
          <StatusPill status={link} compact={!wide} />
        </View>
        {TOOLS.map((tool) => (
          <Pressable key={tool.title} accessibilityRole="button" accessibilityLabel={toolTitle(tool.title)} onPress={() => router.push(tool.href)}
            style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surfaceRaised : c.surface, borderColor: c.hairline }]}>
            <Icon name={tool.icon} size={22} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="label" style={{ fontSize: 16 }}>{toolTitle(tool.title)}</Txt>
              <Txt v="caption" color="inkMuted">{tool.who}</Txt>
            </View>
            {tool.tag ? <RuleBadge tone="draft" label={tool.tag} /> : null}
            <Icon name="chevron" size={18} color={c.inkMuted} />
          </Pressable>
        ))}
        <DevicePrefs />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[3], width: '100%', maxWidth: 820, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], flexWrap: 'wrap', marginBottom: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[4], borderRadius: radius.md, borderWidth: 1 },
});
