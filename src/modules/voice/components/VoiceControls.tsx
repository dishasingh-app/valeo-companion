import React from 'react';
import { Pressable, View } from 'react-native';
import { PrimaryButton, T, TextButton } from '../../../components/ui';
import { Icon } from '../../../components/Icon';
import { makeStyles, useTheme } from '../../../theme';
import type { VoiceState } from '../types/voice.types';

type Props = {
  state: VoiceState;
  muted: boolean;
  onStart: () => void;
  onRetry: () => void;
  onToggleMute: () => void;
  onEnd: () => void;
};

/** Start / Retry before a session; Mute + End during one. */
export function VoiceControls({
  state,
  muted,
  onStart,
  onRetry,
  onToggleMute,
  onEnd,
}: Props) {
  const { colors } = useTheme();
  const s = useStyles();
  if (state === 'idle') {
    return (
      <View style={s.wrap}>
        <PrimaryButton
          label="Start conversation"
          onPress={onStart}
          style={s.primary}
        />
      </View>
    );
  }
  if (state === 'error') {
    return (
      <View style={s.wrap}>
        <PrimaryButton label="Try again" onPress={onRetry} style={s.primary} />
        <TextButton label="End conversation" onPress={onEnd} />
      </View>
    );
  }

  const live = state !== 'connecting';
  return (
    <View style={s.row}>
      <Pressable
        onPress={onToggleMute}
        disabled={!live}
        accessibilityRole="button"
        accessibilityLabel={muted ? 'Unmute microphone' : 'Mute microphone'}
        accessibilityState={{ selected: muted }}
        style={({ pressed }) => [
          s.btn,
          muted && s.btnMuted,
          !live && s.disabled,
          pressed && s.pressed,
        ]}
      >
        <Icon
          name="mic"
          size={22}
          color={muted ? colors.onAccent : colors.ink}
        />
        {muted && <View style={s.slash} />}
      </Pressable>
      <Pressable
        onPress={onEnd}
        accessibilityRole="button"
        style={({ pressed }) => [s.end, pressed && s.pressed]}
      >
        <T v="strong" style={s.endText}>
          End conversation
        </T>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles(({ colors, isNight }) => ({
  wrap: { gap: 4 },
  primary: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', gap: 12 },
  btn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.plain,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnMuted: { backgroundColor: colors.accent, borderColor: colors.accent },
  end: {
    flex: 1,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isNight ? colors.surfaceRaised : colors.ink,
  },
  endText: { color: isNight ? colors.ink : colors.plain, fontSize: 16 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
  slash: {
    position: 'absolute',
    width: 30,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.onAccent,
    transform: [{ rotate: '-45deg' }],
  },
}));
