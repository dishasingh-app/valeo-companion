import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Backdrop, Card, Chip, Orb, Screen, T } from '../../components/ui';
import { Icon, type IconName } from '../../components/Icon';
import { WeekBars } from '../../components/visuals';
import { colors, spacing } from '../../theme';
import { deepSleepWeek } from '../../data/sample';
import type { RootStackParamList } from '../../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Voice'>;

// Slide 4, screen 2: live voice-to-voice session with streamed captions.
// Audio is not wired yet; this is the session UI only.
export function VoiceScreen({ navigation }: Props) {
  const [w, setW] = useState(0);
  const [captions, setCaptions] = useState(true);
  const [muted, setMuted] = useState(false);

  const controls: {
    icon: IconName;
    on?: boolean;
    onPress?: () => void;
    label: string;
  }[] = [
    { icon: 'video', label: 'Camera' },
    {
      icon: 'captions',
      on: captions,
      onPress: () => setCaptions(v => !v),
      label: 'Captions',
    },
    {
      icon: 'mic',
      on: !muted,
      onPress: () => setMuted(v => !v),
      label: 'Microphone',
    },
  ];

  return (
    <Screen
      edges={['top', 'bottom']}
      style={s.body}
      background={
        <Backdrop
          id="voice"
          stops={['#050607', '#07100F', '#123A3A', '#5FA9A6']}
        />
      }
    >
      <View style={s.head}>
        <Chip label="Live" tone="orange" />
        <T v="small" color={colors.inkMuted}>
          Valeo · your BioTwin
        </T>
        <Pressable
          onPress={navigation.goBack}
          hitSlop={10}
          accessibilityLabel="Close"
        >
          <Icon name="close" size={18} color={colors.inkMuted} />
        </Pressable>
      </View>

      <Card style={s.card}>
        <View style={s.between}>
          <T v="small" color={colors.inkMuted}>
            Deep sleep · last 7 nights
          </T>
          <Chip label="−22%" tone="orange" />
        </View>
        <View onLayout={e => setW(e.nativeEvent.layout.width)}>
          {w > 0 && <WeekBars values={deepSleepWeek} width={w} height={34} />}
        </View>
      </Card>

      <View style={s.orb}>
        <Orb size={200} id="voice-orb" />
      </View>

      <T v="small" color={colors.inkMuted} style={s.center}>
        Speaking · tap to interrupt
      </T>
      {captions && (
        <T v="heading" style={[s.center, s.caption]}>
          Two things stand out. Your deep sleep is down 22% since Sunday, and
          your resting heart rate has been high for five days.
        </T>
      )}

      <View style={s.controls}>
        {controls.map(c => (
          <Pressable
            key={c.icon}
            onPress={c.onPress}
            accessibilityLabel={c.label}
            style={[s.ctrl, c.on && s.ctrlOn]}
          >
            <Icon
              name={c.icon}
              size={20}
              color={c.on ? colors.buttonInk : colors.ink}
            />
          </Pressable>
        ))}
        <Pressable
          onPress={navigation.goBack}
          accessibilityLabel="End session"
          style={[s.ctrl, s.end]}
        >
          <Icon name="close" size={20} color="#FFFFFF" />
        </Pressable>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: spacing.md },
  center: { textAlign: 'center' },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  card: {
    marginTop: spacing.md,
    gap: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  orb: { alignItems: 'center', marginVertical: spacing.xl },
  caption: {
    fontSize: 20,
    lineHeight: 28,
    marginTop: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
    marginTop: 'auto',
    marginBottom: spacing.md,
  },
  ctrl: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlOn: { backgroundColor: colors.buttonBg },
  end: { backgroundColor: colors.danger },
});
