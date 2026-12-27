import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
  type Edge,
} from 'react-native-safe-area-context';
import {
  font,
  makeStyles,
  spacing,
  useTheme,
  type TextVariant,
} from '../theme';
import { Icon, type IconName } from './Icon';
import { VMark, Wordmark } from './marks';

// Shared building blocks used across every screen.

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
  const s = useStyles();
  return (
    <SafeAreaView style={s.screen} edges={edges}>
      {background}
      {scroll ? (
        <ScrollView
          contentContainerStyle={[s.scrollBody, style]}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[s.body, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/**
 * Frame for the onboarding steps: back, progress and title on top, content
 * that scrolls when it is taller than the phone, and buttons that stay put.
 * Contour lines behind it at night; a yellow header by day.
 */
export function StepScreen({
  step,
  label,
  title,
  sub,
  onBack,
  footer,
  children,
}: {
  /** 1-4; leave out for a screen before the numbered steps. */
  step?: number;
  label: string;
  title: string;
  sub?: string;
  onBack?: () => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const { colors, isNight } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const back = onBack ? <BackButton onPress={onBack} solid={!isNight} /> : null;
  return (
    <View style={s.screen}>
      {isNight ? (
        <>
          <View style={s.stepMotif} pointerEvents="none">
            <VMark size={330} color={colors.motif} lines={8} width={1.1} />
          </View>
          <View style={[s.stepHead, { paddingTop: insets.top + 12 }]}>
            <View style={s.stepRow}>
              {back}
              <View style={s.segments}>
                {[1, 2, 3, 4].map(i => (
                  <View
                    key={i}
                    style={[s.segment, i <= (step ?? 0) && s.segmentOn]}
                  />
                ))}
              </View>
            </View>
            <T v="label" color={colors.accentText}>
              {label}
            </T>
          </View>
        </>
      ) : (
        <View style={[s.stepHead, { paddingTop: insets.top + 12 }]}>
          <View style={s.stepRow}>
            {back}
            <T v="label" style={s.stepLabel}>
              {label}
            </T>
            <Wordmark height={13} />
          </View>
          <ProgressBar
            value={step ? step / 4 : 0.06}
            color={colors.ink}
            track="#FFDF8B"
            height={6}
          />
        </View>
      )}
      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={s.flex}
          contentContainerStyle={s.stepBody}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={s.stepIntro}>
            <T v="title">{title}</T>
            {sub ? <T color={colors.inkMuted}>{sub}</T> : null}
          </View>
          {children}
        </ScrollView>
        <View
          style={[s.stepFooter, { paddingBottom: Math.max(insets.bottom, 12) }]}
        >
          {footer}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Keeps scrolled content from running under the clock and battery. */
export function StatusStrip() {
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const s = useStyles();
  return (
    <View
      pointerEvents="none"
      style={[s.strip, { height: top, backgroundColor: colors.header }]}
    />
  );
}

export function T({
  children,
  v = 'body',
  color,
  style,
  numberOfLines,
}: {
  children: React.ReactNode;
  v?: TextVariant;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const { colors, typography } = useTheme();
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[typography[v], { color: color ?? colors.ink }, style]}
    >
      {children}
    </Text>
  );
}

export function Label({
  children,
  color,
}: {
  children: React.ReactNode;
  color?: string;
}) {
  const { colors } = useTheme();
  return (
    <T v="label" color={color ?? colors.inkMuted}>
      {children}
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
  const s = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.primary,
        pressed && s.pressed,
        disabled && s.primaryDisabled,
        style,
      ]}
    >
      <Text style={s.primaryText}>{hint ? `${label} · ${hint}` : label}</Text>
    </Pressable>
  );
}

/** A quiet text button under the main one. */
export function TextButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.textButton, pressed && s.pressed]}
    >
      <T v="label" color={colors.inkMuted}>
        {label}
      </T>
    </Pressable>
  );
}

export function SmallButton({
  label,
  onPress,
  outline,
}: {
  label: string;
  onPress?: () => void;
  outline?: boolean;
}) {
  const s = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        s.small,
        outline && s.smallOutline,
        pressed && s.pressed,
      ]}
    >
      <Text style={[s.smallText, outline && s.smallTextOutline]}>{label}</Text>
    </Pressable>
  );
}

export function Card({
  children,
  style,
  onPress,
  highlighted,
  plain,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  highlighted?: boolean;
  /** White instead of cream by day, for lists and charts. */
  plain?: boolean;
}) {
  const st = useStyles();
  const s = [st.card, plain && st.cardPlain, highlighted && st.cardOn, style];
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [...s, pressed && st.pressed]}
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
  /** orange and teal are the server's names for "watch this" and "good". */
  tone?: 'default' | 'orange' | 'teal' | 'accent' | 'header';
}) {
  const { colors, isNight } = useTheme();
  const s = useStyles();
  const c =
    tone === 'orange'
      ? colors.warning
      : tone === 'teal'
      ? colors.positive
      : tone === 'accent'
      ? colors.onAccent
      : colors.ink;
  const bg =
    tone === 'accent'
      ? colors.accent
      : tone === 'header'
      ? colors.onHeaderPanel
      : tone === 'default' || isNight
      ? colors.surfaceRaised
      : colors.track;
  return (
    <View style={[s.chip, { backgroundColor: bg }]}>
      {dot && <View style={[s.dot, { backgroundColor: colors.positive }]} />}
      {icon && <Icon name={icon} size={14} color={c} />}
      <Text style={[s.chipText, { color: c }]}>{label}</Text>
    </View>
  );
}

export function IconCircle({
  name,
  color,
  size = 38,
  bg,
}: {
  name: IconName;
  color?: string;
  size?: number;
  bg?: string;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <View
      style={[
        s.centered,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg ?? colors.iconBg,
        },
      ]}
    >
      <Icon name={name} size={size * 0.5} color={color ?? colors.icon} />
    </View>
  );
}

/** Round outlined button holding one icon. */
export function IconButton({
  name,
  label,
  onPress,
  solid,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  /** Filled, for use on the yellow header. */
  solid?: boolean;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        s.iconButton,
        solid && s.iconButtonSolid,
        pressed && s.pressed,
      ]}
    >
      <Icon name={name} size={20} color={colors.ink} />
    </Pressable>
  );
}

export function BackButton({
  onPress,
  solid,
}: {
  onPress: () => void;
  solid?: boolean;
}) {
  return (
    <IconButton name="back" label="Back" onPress={onPress} solid={solid} />
  );
}

export function ProgressBar({
  value,
  color,
  track,
  height = 6,
}: {
  value: number;
  color?: string;
  track?: string;
  height?: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        height,
        borderRadius: height,
        backgroundColor: track ?? colors.track,
      }}
    >
      <View
        style={{
          height,
          borderRadius: height,
          width: `${Math.max(0, Math.min(1, value)) * 100}%`,
          backgroundColor: color ?? colors.accent,
        }}
      />
    </View>
  );
}

export function SectionHeader({
  title,
  note,
}: {
  title: string;
  note?: string;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <View style={s.section}>
      <T v="heading">{title}</T>
      {note ? (
        <T v="small" color={colors.inkMuted}>
          {note}
        </T>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, isNight }) => ({
  flex: { flex: 1 },
  strip: { position: 'absolute', top: 0, left: 0, right: 0 },
  screen: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, paddingHorizontal: 20 },
  scrollBody: { paddingHorizontal: 20, paddingBottom: 130 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },

  stepMotif: { position: 'absolute', right: -120, top: -110 },
  stepHead: isNight
    ? { paddingHorizontal: 20, gap: 14 }
    : {
        paddingHorizontal: 20,
        paddingBottom: 20,
        gap: 16,
        backgroundColor: colors.header,
        borderBottomLeftRadius: 26,
        borderBottomRightRadius: 26,
      },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    minHeight: 44,
  },
  stepLabel: { flex: 1, textAlign: 'center' },
  segments: { flex: 1, flexDirection: 'row', gap: 6 },
  segment: {
    flex: 1,
    height: 3,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  segmentOn: { backgroundColor: colors.accent },
  stepBody: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: isNight ? 14 : 20,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  stepIntro: { gap: 6 },
  stepFooter: { paddingHorizontal: 20, paddingTop: 8, gap: 4 },

  primary: {
    backgroundColor: colors.accent,
    borderRadius: radius.button,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  primaryDisabled: { opacity: 0.4 },
  primaryText: { ...font('semibold'), color: colors.onAccent, fontSize: 16 },
  textButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.button,
    minHeight: 40,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallOutline: {
    backgroundColor: 'transparent',
    borderColor: colors.border,
  },
  smallText: { ...font('semibold'), color: colors.onAccent, fontSize: 13 },
  smallTextOutline: { color: colors.ink },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardPlain: { backgroundColor: colors.plain },
  cardOn: { borderColor: colors.accent, backgroundColor: colors.selected },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  chipText: { ...font('semibold'), fontSize: 12, lineHeight: 17 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonSolid: { backgroundColor: colors.plain, borderColor: colors.plain },
  section: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.lg,
    marginBottom: 10,
  },
}));

export const layout = StyleSheet.create({ flex: { flex: 1 } });
