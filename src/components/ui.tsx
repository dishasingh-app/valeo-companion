import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { colors, radius, spacing, typography } from '../theme';
import { Icon, type IconName } from './Icon';

// Shared building blocks used across every screen in the slides.

export function Screen({
  children,
  scroll,
  edges = ['top'],
  style,
  background,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  background?: React.ReactNode;
}) {
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {background}
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.scrollBody, style]}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.body, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function T({
  children,
  v = 'body',
  color = colors.ink,
  style,
  numberOfLines,
}: {
  children: React.ReactNode;
  v?: keyof typeof typography;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[typography[v], { color }, style]}
    >
      {children}
    </Text>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return (
    <T v="label" color={colors.inkMuted}>
      {typeof children === 'string' ? children.toUpperCase() : children}
    </T>
  );
}

export function PrimaryButton({
  label,
  onPress,
  hint,
  style,
  disabled,
}: {
  label: string;
  onPress: () => void;
  hint?: string;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.primary,
        pressed && styles.pressed,
        disabled && styles.primaryDisabled,
        style,
      ]}
    >
      <Text style={styles.primaryText}>
        {label}
        {hint ? <Text style={styles.primaryHint}>{`  ·  ${hint}`}</Text> : null}
      </Text>
    </Pressable>
  );
}

export function SmallButton({
  label,
  onPress,
  dark,
}: {
  label: string;
  onPress?: () => void;
  dark?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.small,
        dark && styles.smallDark,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.smallText, dark && { color: colors.ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Card({
  children,
  style,
  onPress,
  highlighted,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  highlighted?: boolean;
}) {
  const s = [styles.card, highlighted && styles.cardOn, style];
  return onPress ? (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [...s, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  ) : (
    <View style={s}>{children}</View>
  );
}

export function Chip({
  label,
  icon,
  dot,
  tone = 'default',
}: {
  label: string;
  icon?: IconName;
  dot?: boolean;
  tone?: 'default' | 'orange' | 'teal';
}) {
  const c =
    tone === 'orange'
      ? colors.orange
      : tone === 'teal'
      ? colors.teal
      : colors.inkMuted;
  return (
    <View style={styles.chip}>
      {dot && <View style={[styles.dot, { backgroundColor: colors.teal }]} />}
      {icon && <Icon name={icon} size={12} color={c} />}
      <Text
        style={[
          typography.small,
          styles.chipText,
          { color: tone === 'default' ? colors.ink : c },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function IconCircle({
  name,
  color = colors.ink,
  size = 36,
  bg = colors.surfaceRaised,
}: {
  name: IconName;
  color?: string;
  size?: number;
  bg?: string;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        ...styles.centered,
      }}
    >
      <Icon name={name} size={size * 0.5} color={color} />
    </View>
  );
}

export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={onPress}
      hitSlop={10}
      style={styles.back}
    >
      <Icon name="back" size={16} color={colors.inkMuted} />
    </Pressable>
  );
}

export function ProgressBar({
  value,
  color = colors.teal,
  track = colors.border,
  height = 3,
}: {
  value: number;
  color?: string;
  track?: string;
  height?: number;
}) {
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track }}>
      <View
        style={{
          height,
          borderRadius: height,
          width: `${Math.max(0, Math.min(1, value)) * 100}%`,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

// Glowing teal orb: the Valeo "twin" mark used on Ask, onboarding and tabs.
export function Orb({ size = 72, id = 'orb' }: { size?: number; id?: string }) {
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="38%" cy="32%" r="70%">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="0.35" stopColor="#B9ECE6" />
          <Stop offset="0.8" stopColor="#4FA7A2" />
          <Stop offset="1" stopColor="#24524F" />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
    </Svg>
  );
}

// Full-bleed vertical gradient used where the slides show photography.
// Replace with real imagery once assets are supplied.
export function Backdrop({
  stops,
  id,
  height,
}: {
  stops: string[];
  id: string;
  height?: number | `${number}%`;
}) {
  return (
    <View
      style={[StyleSheet.absoluteFill, height ? { height } : null]}
      pointerEvents="none"
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            {stops.map((c, i) => (
              <Stop key={c + i} offset={i / (stops.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.section}>
      <T v="heading">{title}</T>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8} style={styles.row}>
          <T v="small" color={colors.inkMuted}>
            {action}
          </T>
          <Icon name="chevron" size={12} color={colors.inkMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, paddingHorizontal: spacing.lg },
  scrollBody: { paddingHorizontal: spacing.md, paddingBottom: 120 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  centered: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
  primary: {
    backgroundColor: colors.buttonBg,
    borderRadius: radius.pill,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  primaryDisabled: { opacity: 0.35 },
  primaryText: { color: colors.buttonInk, fontSize: 16, fontWeight: '600' },
  primaryHint: { color: '#6B7176', fontWeight: '400' },
  small: {
    backgroundColor: colors.buttonBg,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: 'center',
  },
  smallDark: { backgroundColor: colors.surfaceRaised },
  smallText: { color: colors.buttonInk, fontSize: 13, fontWeight: '600' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  cardOn: {
    borderColor: colors.inkMuted,
    backgroundColor: colors.surfaceRaised,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: 'flex-start',
  },
  chipText: { fontSize: 12 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  back: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.lg,
    marginBottom: spacing.sm + 2,
  },
});
