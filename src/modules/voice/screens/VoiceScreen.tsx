import React, { useCallback } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Chip,
  IconButton,
  Screen,
  SmallButton,
  T,
} from '../../../components/ui';
import { VMark, Wordmark } from '../../../components/marks';
import { Icon } from '../../../components/Icon';
import { makeStyles, spacing, useTheme } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppState } from '../../../state/AppState';
import { useStarters } from '../../../api/useStarters';
import { openValeoItem } from '../../../api/valeoLinks';
import { useVoiceSession } from '../hooks/useVoiceSession';
import { VoiceOrb } from '../components/VoiceOrb';
import { VoiceControls } from '../components/VoiceControls';
import { TranscriptView } from '../components/TranscriptView';
import type { VoiceState } from '../types/voice.types';

type Props = NativeStackScreenProps<RootStackParamList, 'Voice'>;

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
  const { colors, isNight } = useTheme();
  const s = useStyles();
  const { member } = useAppState();
  const hi = member?.firstName ? `Hi ${member.firstName}` : 'Hi';
  const starters = useStarters();
  // Only while BioTwin is waiting for a question, and never one already asked.
  const suggestions =
    v.state === 'idle' || v.state === 'listening'
      ? starters.filter(
          q => !v.transcript.some(t => t.role === 'user' && t.text === q),
        )
      : [];
  const live = v.state !== 'idle' && v.state !== 'error';

  const close = useCallback(() => {
    manager.end();
    navigation.goBack();
  }, [manager, navigation]);

  const subscribeLevel = useCallback(
    (fn: Parameters<typeof manager.onLevel>[0]) => manager.onLevel(fn),
    [manager],
  );

  const fresh = v.transcript.length === 0;
  const status = (
    <T
      v={isNight ? 'label' : 'body'}
      color={
        v.state === 'error'
          ? colors.warning
          : isNight
          ? colors.accentText
          : colors.inkMuted
      }
      style={isNight ? s.center : null}
    >
      {statusLine(v.state, v.muted, v.reconnectAttempt)}
    </T>
  );
  const orb = (
    <VoiceOrb
      state={v.state}
      size={isNight ? 176 : 112}
      spread={isNight ? 1.4 : 1.3}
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
  );

  return (
    <Screen
      edges={['top', 'bottom']}
      background={
        isNight ? (
          <View style={s.motif} pointerEvents="none">
            <VMark size={560} color={colors.motif} lines={10} step={0.09} />
          </View>
        ) : null
      }
    >
      <View style={s.head}>
        <IconButton name="close" label="Close" onPress={close} />
        {isNight ? <T v="heading">BioTwin</T> : <Wordmark height={14} />}
        <View style={s.headRight}>
          {live ? (
            <Chip label="Live" tone={isNight ? 'accent' : 'default'} />
          ) : null}
        </View>
      </View>

      {isNight ? (
        <View style={s.nightOrb}>
          {fresh ? (
            <T v="title" style={s.center}>{`${hi}, how are you feeling?`}</T>
          ) : null}
          <View style={s.orb}>{orb}</View>
          {status}
        </View>
      ) : (
        <View style={s.dayOrb}>
          {orb}
          <View style={s.flex}>
            <T v="title">{fresh ? `${hi}, how are you feeling?` : hi}</T>
            {status}
          </View>
        </View>
      )}

      <View style={s.transcript}>
        {v.state === 'error' && v.error ? (
          <View style={s.errorBox}>
            <Icon name="info" size={18} color={colors.warning} />
            <T v="body" style={s.errorText}>
              {v.error.message}
            </T>
          </View>
        ) : null}
        <TranscriptView
          entries={v.transcript}
          onCard={item => openValeoItem(item.id, 'voice', item.url)}
          placeholder={
            v.state === 'idle'
              ? 'Tap a question below, or just talk'
              : undefined
          }
        />
      </View>

      {!isNight && fresh && suggestions.length ? (
        <View style={s.asks}>
          <T v="label" color={colors.inkMuted}>
            Try asking
          </T>
          {suggestions.slice(0, 3).map(q => (
            <Pressable
              key={q}
              accessibilityRole="button"
              onPress={() => v.sendText(q)}
              style={({ pressed }) => [s.askRow, pressed && s.pressed]}
            >
              <T style={s.flex}>{q}</T>
              <Icon name="chevron" size={14} color={colors.inkMuted} />
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={s.suggestions}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.suggestionRow}
          >
            {suggestions.map(q => (
              <SmallButton
                key={q}
                label={q}
                outline
                onPress={() => v.sendText(q)}
              />
            ))}
          </ScrollView>
        </View>
      )}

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

const useStyles = makeStyles(({ colors, radius }) => ({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.75 },
  motif: { position: 'absolute', left: -84, top: -40 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  headRight: { minWidth: 44, alignItems: 'flex-end' },
  nightOrb: { marginTop: 12, gap: 4 },
  orb: { alignItems: 'center' },
  dayOrb: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    marginLeft: -12,
  },
  transcript: { flex: 1, minHeight: 120, marginTop: 12 },
  // Fixed height, so the screen doesn't jump when suggestions come and go.
  suggestions: { height: 52, marginHorizontal: -20 },
  suggestionRow: { gap: 8, alignItems: 'center', paddingHorizontal: 20 },
  asks: { gap: 8 },
  askRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.plain,
  },
  errorBox: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors.surface,
    marginBottom: spacing.sm,
  },
  errorText: { flex: 1 },
  controls: { paddingTop: 12, paddingBottom: spacing.md },
}));
