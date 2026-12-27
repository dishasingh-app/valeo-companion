import React from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusStrip, T } from '../../components/ui';
import { Wordmark } from '../../components/marks';
import { Icon, type IconName } from '../../components/Icon';
import {
  makeStyles,
  spacing,
  useTheme,
  useThemePreference,
  type ThemePreference,
} from '../../theme';
import { useAppState } from '../../state/AppState';
import { useWatchStatus } from '../watch/useWatchData';
import { APP_BUILD, APP_NAME, APP_VERSION } from '../../config/app';
import { FaceScan } from '@valeo/face-scan';
import { openValeoItem } from '../../api/valeoLinks';

const BLANK = '–';

// Proves the JS → Kotlin → C++ path of the face-scan module. null on iOS.
const faceScanInfo = FaceScan.isAvailable() ? FaceScan.getInfo() : null;

type Row = {
  icon: IconName;
  label: string;
  value?: string;
  danger?: boolean;
  live?: boolean;
  onPress?: () => void;
};

const LOOKS: { value: ThemePreference; label: string; icon: IconName }[] = [
  { value: 'system', label: 'System', icon: 'phone' },
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
];

// Third tab: a drawer-style menu for profile, the watch, legal and app info.
// Profile fields come from the Valeo Business member once a session exists.
export function MenuScreen() {
  const navigation = useNavigation();
  const { signOut, member } = useAppState();
  const w = useWatchStatus();
  const { colors, isNight } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();

  const watchValue = !w.available
    ? 'Phone only'
    : !w.paired
    ? 'Not paired'
    : w.connection === 'connected'
    ? `${w.paired.name} · connected`
    : `${w.paired.name} · ${w.connection}`;

  const doc = (title: string) => () =>
    navigation.navigate('Document', { title });

  const sections: { title: string; rows: Row[] }[] = [
    {
      title: 'Account',
      rows: [
        {
          icon: 'person',
          label: 'Personal details',
          onPress: doc('Personal details'),
        },
        {
          icon: 'watch',
          label: 'Smartwatch',
          value: watchValue,
          live: w.connection === 'connected',
          onPress: () => navigation.navigate('PairDevice'),
        },
        { icon: 'bell', label: 'Notifications', onPress: doc('Notifications') },
        {
          icon: 'flask',
          label: 'Valeo coach and tests',
          onPress: () => openValeoItem('coach', 'menu'),
        },
      ],
    },
    {
      title: 'Privacy',
      rows: [
        {
          icon: 'shield',
          label: 'Privacy policy',
          onPress: doc('Privacy policy'),
        },
        { icon: 'doc', label: 'Terms of use', onPress: doc('Terms of use') },
        {
          icon: 'list',
          label: 'Data and permissions',
          onPress: doc('Data and permissions'),
        },
      ],
    },
    {
      title: 'Support',
      rows: [
        {
          icon: 'help',
          label: 'Help and support',
          onPress: doc('Help and support'),
        },
        { icon: 'info', label: 'About', onPress: doc('About') },
      ],
    },
  ];

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'You will go back to the start screen.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: signOut },
    ]);

  const name = member
    ? [member.firstName, member.lastName].filter(Boolean).join(' ') || BLANK
    : BLANK;

  return (
    <View style={s.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scroll}
      >
        <View style={[s.head, { paddingTop: insets.top + 16 }]}>
          <View style={s.titleRow}>
            <T v="title">Menu</T>
            {isNight ? null : <Wordmark height={14} />}
          </View>
          <Pressable
            onPress={doc('Profile')}
            style={({ pressed }) => [s.profile, pressed && s.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Profile"
          >
            <View style={s.avatar}>
              {name === BLANK ? (
                <Icon name="person" size={26} color={colors.onAccent} />
              ) : (
                <T v="title" color={colors.onAccent}>
                  {name[0].toUpperCase()}
                </T>
              )}
            </View>
            <View style={s.flex}>
              <T v="heading">{name}</T>
              <T v="small" color={colors.onHeaderMuted}>
                {member?.employerFull
                  ? `Sponsored by ${member.employerFull}`
                  : BLANK}
              </T>
            </View>
            <Icon name="chevron" size={14} color={colors.onHeaderMuted} />
          </Pressable>
        </View>

        <View style={s.body}>
          <AppearancePicker />

          {sections.map(sec => (
            <View key={sec.title} style={s.section}>
              <T v="label" color={colors.inkMuted}>
                {sec.title}
              </T>
              <View style={s.group}>
                {sec.rows.map((r, i) => (
                  <MenuRow
                    key={r.label}
                    row={r}
                    last={i === sec.rows.length - 1}
                  />
                ))}
              </View>
            </View>
          ))}

          <View style={s.section}>
            <View style={s.group}>
              <MenuRow
                row={{
                  icon: 'logout',
                  label: 'Sign out',
                  danger: true,
                  onPress: confirmSignOut,
                }}
                last
              />
            </View>
          </View>

          <View style={s.version}>
            <T v="small" color={colors.inkMuted}>
              {APP_NAME}
            </T>
            <T v="small" color={colors.inkMuted}>
              Version {APP_VERSION} (build {APP_BUILD})
            </T>
            {faceScanInfo ? (
              <T v="small" color={colors.inkMuted}>
                Face scan core {faceScanInfo.coreVersion} (
                {faceScanInfo.algorithm})
              </T>
            ) : null}
          </View>
        </View>
      </ScrollView>
      <StatusStrip />
    </View>
  );
}

/** Light, dark, or whatever the phone is set to. */
function AppearancePicker() {
  const { preference, setPreference } = useThemePreference();
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <View style={s.section}>
      <T v="label" color={colors.inkMuted}>
        Appearance
      </T>
      <View style={s.looks} accessibilityRole="radiogroup">
        {LOOKS.map(l => {
          const on = l.value === preference;
          const color = on ? colors.onAccent : colors.ink;
          return (
            <Pressable
              key={l.value}
              onPress={() => setPreference(l.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={l.label}
              style={[s.look, on && s.lookOn]}
            >
              <Icon name={l.icon} size={18} color={color} />
              <T v="label" color={color}>
                {l.label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function MenuRow({ row, last }: { row: Row; last: boolean }) {
  const { colors } = useTheme();
  const s = useStyles();
  const color = row.danger ? colors.danger : colors.icon;
  return (
    <Pressable
      onPress={row.onPress}
      accessibilityRole="button"
      accessibilityLabel={row.label}
      style={({ pressed }) => [s.row, !last && s.rowLine, pressed && s.pressed]}
    >
      <Icon name={row.icon} size={20} color={color} />
      <T style={s.flex} color={row.danger ? colors.danger : colors.ink}>
        {row.label}
      </T>
      {row.value ? (
        <T
          v="small"
          color={row.live ? colors.positive : colors.inkMuted}
          numberOfLines={1}
          style={s.value}
        >
          {row.value}
        </T>
      ) : null}
      {row.danger ? null : (
        <Icon name="chevron" size={14} color={colors.inkMuted} />
      )}
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors, radius, isNight }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { paddingBottom: 140 },
  head: isNight
    ? { paddingHorizontal: 20, gap: 16 }
    : {
        paddingHorizontal: 20,
        paddingBottom: 22,
        gap: 16,
        backgroundColor: colors.header,
        borderBottomLeftRadius: 30,
        borderBottomRightRadius: 30,
      },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    ...(isNight
      ? {
          padding: spacing.md,
          borderRadius: radius.md,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
        }
      : {}),
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isNight ? colors.accent : colors.onHeaderPanel,
  },
  body: { paddingHorizontal: 20 },
  section: { marginTop: 20, gap: spacing.sm },
  looks: {
    flexDirection: 'row',
    gap: 6,
    padding: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  look: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 44,
    borderRadius: radius.md - 6,
  },
  lookOn: { backgroundColor: colors.accent },
  group: {
    borderRadius: radius.md,
    backgroundColor: colors.plain,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    marginHorizontal: spacing.md,
  },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.border },
  pressed: { opacity: 0.6 },
  value: { maxWidth: 160 },
  version: { alignItems: 'center', gap: 2, marginTop: spacing.xl },
}));
