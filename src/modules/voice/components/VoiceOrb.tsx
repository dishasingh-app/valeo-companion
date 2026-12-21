import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import type { VoiceState } from '../types/voice.types';
import type { LevelSource } from '../services/VoiceSessionManager';

type Props = {
  state: VoiceState;
  size?: number;
  /** Subscribe to live audio levels (mic while listening, voice while speaking). */
  subscribeLevel?: (
    fn: (level: number, source: LevelSource) => void,
  ) => () => void;
  onPress?: () => void;
  accessibilityLabel?: string;
};

// Breathing period per state: calm when idle, quicker while thinking.
const BREATHE_MS: Record<VoiceState, number> = {
  idle: 3600,
  connecting: 1600,
  listening: 2600,
  processing: 1200,
  speaking: 2400,
  interrupted: 2600,
  disconnected: 1600,
  error: 4000,
};

/**
 * Glowing cyan/blue BioTwin orb. Everything animates on the native driver:
 * a breathing loop, a level-driven swell (mic or assistant voice), a spinning
 * arc while connecting/thinking, and a warm tint on error.
 */
export function VoiceOrb({
  state,
  size = 220,
  subscribeLevel,
  onPress,
  accessibilityLabel,
}: Props) {
  const breathe = useRef(new Animated.Value(0)).current;
  const level = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const arcOpacity = useRef(new Animated.Value(0)).current;
  const errorTint = useRef(new Animated.Value(0)).current;

  // Breathing loop, restarted at the state's tempo.
  useEffect(() => {
    const half = BREATHE_MS[state] / 2;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: half,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: half,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [state, breathe]);

  // Spinner arc for connecting / thinking / reconnecting.
  const busy =
    state === 'connecting' ||
    state === 'processing' ||
    state === 'disconnected';
  useEffect(() => {
    Animated.timing(arcOpacity, {
      toValue: busy ? 1 : 0,
      duration: 250,
      useNativeDriver: true,
    }).start();
    if (!busy) return;
    spin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: state === 'processing' ? 1400 : 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [busy, state, spin, arcOpacity]);

  useEffect(() => {
    Animated.timing(errorTint, {
      toValue: state === 'error' ? 1 : 0,
      duration: 300,
      useNativeDriver: true,
    }).start();
    if (state !== 'listening' && state !== 'speaking') {
      Animated.timing(level, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
  }, [state, errorTint, level]);

  // Live levels -> swell. Short timing smooths the ~10-16 Hz updates.
  const reactive = state === 'listening' || state === 'speaking';
  useEffect(() => {
    if (!subscribeLevel || !reactive) return;
    return subscribeLevel(v => {
      Animated.timing(level, {
        toValue: v,
        duration: 110,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    });
  }, [subscribeLevel, reactive, level]);

  const glowScale = useMemo(
    () =>
      Animated.add(
        Animated.add(0.92, Animated.multiply(breathe, 0.08)),
        Animated.multiply(level, 0.38),
      ),
    [breathe, level],
  );
  const glowOpacity = useMemo(
    () =>
      Animated.add(
        Animated.add(0.45, Animated.multiply(breathe, 0.15)),
        Animated.multiply(level, 0.4),
      ),
    [breathe, level],
  );
  const coreScale = useMemo(
    () =>
      Animated.add(
        Animated.add(0.97, Animated.multiply(breathe, 0.03)),
        Animated.multiply(level, 0.12),
      ),
    [breathe, level],
  );
  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const box = size * 1.7;
  const core = size;
  const r = core / 2;
  const arcR = r + 14;
  const arcLen = 2 * Math.PI * arcR;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[styles.box, { width: box, height: box }]}
    >
      {/* outer glow */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.center,
          { opacity: glowOpacity, transform: [{ scale: glowScale }] },
        ]}
      >
        <Svg width={box} height={box}>
          <Defs>
            <RadialGradient id="vo-glow" cx="50%" cy="50%" r="50%">
              <Stop offset="0.35" stopColor="#3FD4F0" stopOpacity={0.55} />
              <Stop offset="0.6" stopColor="#2A7FE0" stopOpacity={0.22} />
              <Stop offset="1" stopColor="#0A1C3A" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={box / 2} cy={box / 2} r={box / 2} fill="url(#vo-glow)" />
        </Svg>
      </Animated.View>

      {/* spinner arc */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.center,
          { opacity: arcOpacity, transform: [{ rotate }] },
        ]}
      >
        <Svg width={box} height={box}>
          <Circle
            cx={box / 2}
            cy={box / 2}
            r={arcR}
            stroke="#9BEFFF"
            strokeOpacity={0.85}
            strokeWidth={2.5}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${arcLen * 0.22} ${arcLen}`}
          />
        </Svg>
      </Animated.View>

      {/* core */}
      <Animated.View
        style={[
          styles.center,
          { width: core, height: core, transform: [{ scale: coreScale }] },
        ]}
      >
        <Svg width={core} height={core}>
          <Defs>
            <RadialGradient id="vo-core" cx="38%" cy="32%" r="72%">
              <Stop offset="0" stopColor="#FFFFFF" />
              <Stop offset="0.22" stopColor="#C9F6FF" />
              <Stop offset="0.55" stopColor="#3CC8EC" />
              <Stop offset="0.85" stopColor="#1F6FD1" />
              <Stop offset="1" stopColor="#0E2F66" />
            </RadialGradient>
          </Defs>
          <Circle cx={r} cy={r} r={r} fill="url(#vo-core)" />
        </Svg>
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: errorTint }]}
        >
          {/* Gradients are scoped per <Svg> root on Android: define it here. */}
          <Svg width={core} height={core}>
            <Defs>
              <RadialGradient id="vo-err" cx="38%" cy="32%" r="72%">
                <Stop offset="0" stopColor="#FFF4EC" />
                <Stop offset="0.5" stopColor="#E38B4F" />
                <Stop offset="1" stopColor="#5A2414" />
              </RadialGradient>
            </Defs>
            <Circle cx={r} cy={r} r={r} fill="url(#vo-err)" />
          </Svg>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
