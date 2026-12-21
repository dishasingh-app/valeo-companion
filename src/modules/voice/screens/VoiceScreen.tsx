import React, { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Backdrop, Chip, Screen, T } from '../../../components/ui';
import { Icon } from '../../../components/Icon';
import { colors, spacing } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { useVoiceSession } from '../hooks/useVoiceSession';
import { VoiceOrb } from '../components/VoiceOrb';
import { VoiceControls } from '../components/VoiceControls';
import { TranscriptView } from '../components/TranscriptView';
import type { VoiceState } from '../types/voice.types';

type Props = NativeStackScreenProps<RootStackParamList, 'Voice'>;

// Fictional demo user; matches valeo-voice-server/src/data/mockTwin.json.
const USER_NAME = 'Omar';

function statusLine(
  state: VoiceState,
  muted: boolean,
  attempt: number,
): string {
  switch (state) {
    case 'idle':
      return 'Tap start and just talk';
    case 'connecting':
      return attempt ? `Connecting… (try ${attempt + 1})` : 'Connecting…';
    case 'listening':
      return muted ? 'Microphone off' : 'Listening';
    case 'processing':
      return 'Thinking…';
    case 'speaking':
      return 'Speaking · tap the orb to interrupt';
    case 'interrupted':
      return 'Go ahead, I’m listening';
    case 'disconnected':
      return `Connection lost · reconnecting (${attempt}/5)`;
    case 'error':
      return 'Something went wrong';
  }
}

// Slide 4, screen 2: live voice-to-voice session with streamed captions.
export function VoiceScreen({ navigation }: Props) {
  const v = useVoiceSession();
  const { manager } = v;
  const live = v.state !== 'idle' && v.state !== 'error';

  const close = useCallback(() => {
    manager.end();
    navigation.goBack();
  }, [manager, navigation]);

  const subscribeLevel = useCallback(
    (fn: Parameters<typeof manager.onLevel>[0]) => manager.onLevel(fn),
    [manager],
  );

  return (
    <Screen
      edges={['top', 'bottom']}
      style={s.body}
      background={
        <Backdrop
          id="voice-bg"
          stops={['#04070B', '#050B14', '#0A1F33', '#0F3A4E']}
        />
      }
    >
      <View style={s.head}>
        <Pressable
          onPress={close}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <Icon name="close" size={20} color={colors.inkMuted} />
        </Pressable>
        <T v="heading" style={s.title}>
          BioTwin
        </T>
        <View style={s.headRight}>
          {live ? <Chip label="Live" tone="teal" dot /> : null}
        </View>
      </View>

      <View style={s.greeting}>
        <T v="title" style={s.center}>
          {v.transcript.length
            ? `Hi ${USER_NAME}`
            : `Hi ${USER_NAME}, how are you feeling?`}
        </T>
        <T
          v="small"
          color={v.state === 'error' ? colors.orange : colors.inkMuted}
          style={[s.center, s.status]}
        >
          {statusLine(v.state, v.muted, v.reconnectAttempt)}
        </T>
      </View>

      <View style={s.orb}>
        <VoiceOrb
          state={v.state}
          size={168}
          subscribeLevel={subscribeLevel}
          onPress={
            v.state === 'speaking'
              ? v.interrupt
              : v.state === 'idle'
              ? v.start
              : undefined
          }
          accessibilityLabel={
            v.state === 'speaking' ? 'Interrupt BioTwin' : 'BioTwin'
          }
        />
      </View>

      <View style={s.transcript}>
        {v.state === 'error' && v.error ? (
          <View style={s.errorBox}>
            <Icon name="info" size={18} color={colors.orange} />
            <T v="body" style={s.errorText}>
              {v.error.message}
            </T>
          </View>
        ) : null}
        <TranscriptView
          entries={v.transcript}
          placeholder={
            v.state === 'idle' ? 'Try “How did I sleep last night?”' : undefined
          }
        />
      </View>

      <View style={s.controls}>
        <VoiceControls
          state={v.state}
          muted={v.muted}
          onStart={v.start}
          onRetry={v.retry}
          onToggleMute={v.toggleMute}
          onEnd={v.state === 'idle' || v.state === 'error' ? close : v.end}
        />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: spacing.lg },
  center: { textAlign: 'center' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  title: { letterSpacing: 0.3 },
  headRight: { minWidth: 20, alignItems: 'flex-end' },
  greeting: { marginTop: spacing.lg, gap: 6 },
  status: { minHeight: 18 },
  orb: { alignItems: 'center', marginVertical: -spacing.md },
  transcript: { flex: 1, minHeight: 120 },
  errorBox: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(227,139,79,0.12)',
    marginBottom: spacing.sm,
  },
  errorText: { flex: 1 },
  controls: { paddingTop: spacing.md, paddingBottom: spacing.md },
});
