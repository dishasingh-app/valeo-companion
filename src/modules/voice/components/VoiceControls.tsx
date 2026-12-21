import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PrimaryButton, T } from '../../../components/ui';
import { Icon } from '../../../components/Icon';
import { colors } from '../../../theme';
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
        <Pressable
          onPress={onEnd}
          hitSlop={10}
          accessibilityRole="button"
          style={s.textBtn}
        >
          <T v="small" color={colors.inkMuted}>
            End conversation
          </T>
        </Pressable>
      </View>
    );
  }

  const live = state !== 'connecting';
  return (
    <View style={s.row}>
      <View style={s.item}>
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
            color={muted ? colors.buttonInk : colors.ink}
          />
          {muted && <View style={s.slash} />}
        </Pressable>
        <T v="small" color={colors.inkMuted}>
          {muted ? 'Unmute' : 'Mute'}
        </T>
      </View>
      <View style={s.item}>
        <Pressable
          onPress={onEnd}
          accessibilityRole="button"
          accessibilityLabel="End conversation"
          style={({ pressed }) => [s.btn, s.end, pressed && s.pressed]}
        >
          <Icon name="close" size={22} color="#FFFFFF" />
        </Pressable>
        <T v="small" color={colors.inkMuted}>
          End
        </T>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 14 },
  primary: { alignSelf: 'stretch' },
  textBtn: { paddingVertical: 6 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 56 },
  item: { alignItems: 'center', gap: 8 },
  btn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnMuted: { backgroundColor: colors.buttonBg },
  end: { backgroundColor: colors.danger, borderColor: 'transparent' },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
  slash: {
    position: 'absolute',
    width: 30,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.buttonInk,
    transform: [{ rotate: '-45deg' }],
  },
});
