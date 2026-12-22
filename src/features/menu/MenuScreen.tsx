import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconCircle, T } from '../../components/ui';
import { Icon, type IconName } from '../../components/Icon';
import { colors, radius, spacing } from '../../theme';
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
  tint?: string;
  onPress?: () => void;
};

// Third tab: a drawer-style menu for profile, the watch, legal and app info.
// Profile fields come from the Valeo Business member once a session exists.
export function MenuScreen() {
  const navigation = useNavigation();
  const { signOut, member } = useAppState();
  const w = useWatchStatus();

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
          tint: colors.teal,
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

  return (
    <View style={s.root}>
      <SafeAreaView edges={['top']} style={s.flex}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.scroll}
        >
          <T v="title" style={s.title}>
            Menu
          </T>

          <Pressable
            onPress={doc('Profile')}
            style={({ pressed }) => [s.profile, pressed && s.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Profile"
          >
            <View style={s.avatar}>
              <Icon name="person" size={24} color={colors.inkMuted} />
            </View>
            <View style={s.flex}>
              <T v="heading">
                {member
                  ? [member.firstName, member.lastName]
                      .filter(Boolean)
                      .join(' ') || BLANK
                  : BLANK}
              </T>
              <T v="small" color={colors.inkFaint}>
                {member?.employerFull
                  ? `Sponsored by ${member.employerFull}`
                  : BLANK}
              </T>
            </View>
            <Icon name="chevron" size={14} color={colors.inkFaint} />
          </Pressable>

          {sections.map(sec => (
            <View key={sec.title} style={s.section}>
              <T v="small" color={colors.inkFaint} style={s.sectionTitle}>
                {sec.title.toUpperCase()}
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
                  tint: colors.danger,
                  onPress: confirmSignOut,
                }}
                last
              />
            </View>
          </View>

          <View style={s.version}>
            <T v="small" color={colors.inkFaint}>
              {APP_NAME}
            </T>
            <T v="small" color={colors.inkFaint}>
              Version {APP_VERSION} (build {APP_BUILD})
            </T>
            {faceScanInfo ? (
              <T v="small" color={colors.inkFaint}>
                Face scan core {faceScanInfo.coreVersion} (
                {faceScanInfo.algorithm})
              </T>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function MenuRow({ row, last }: { row: Row; last: boolean }) {
  return (
    <Pressable
      onPress={row.onPress}
      accessibilityRole="button"
      accessibilityLabel={row.label}
      style={({ pressed }) => [s.row, !last && s.rowLine, pressed && s.pressed]}
    >
      <IconCircle name={row.icon} size={30} color={row.tint ?? colors.ink} />
      <T style={[s.flex, row.tint === colors.danger && s.danger]}>
        {row.label}
      </T>
      {row.value ? (
        <T v="small" color={colors.inkMuted} numberOfLines={1} style={s.value}>
          {row.value}
        </T>
      ) : null}
      {row.tint !== colors.danger && (
        <Icon name="chevron" size={14} color={colors.inkFaint} />
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: spacing.md, paddingBottom: 140 },
  title: { paddingTop: spacing.md, paddingBottom: spacing.lg },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
  section: { marginTop: spacing.lg },
  sectionTitle: { letterSpacing: 1.2, marginBottom: spacing.sm, marginLeft: 4 },
  group: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  rowLine: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { opacity: 0.6 },
  value: { maxWidth: 160 },
  danger: { color: colors.danger },
  version: { alignItems: 'center', gap: 2, marginTop: spacing.xl },
});
