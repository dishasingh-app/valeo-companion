import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Backdrop, PrimaryButton, T } from '../../components/ui';
import { Icon, type IconName } from '../../components/Icon';
import { colors, radius, spacing } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Checkout'>;

const ROWS: { k: string; v: string; sub?: string; icon?: IconName }[] = [
  { k: 'Card', v: 'Visa ···· 4412' },
  {
    k: 'Delivery',
    v: 'Meridian HQ reception',
    sub: 'Supplement pack · Tue 16 Dec',
  },
];

// Slide 4, screen 4: payment sheet with the employer co-pay.
// No payment provider is connected; "Pay" only shows a confirmation.
export function CheckoutScreen({ navigation }: Props) {
  const [paid, setPaid] = useState(false);
  return (
    <View style={s.root}>
      <Backdrop id="checkout" stops={['#1A2030', '#0E121C', '#050607']} />
      <Pressable
        style={s.flex}
        onPress={navigation.goBack}
        accessibilityLabel="Close"
      />
      <View style={s.sheet}>
        <View style={s.between}>
          <T v="heading">Checkout</T>
          <Pressable onPress={navigation.goBack} hitSlop={10} style={s.close}>
            <Icon name="close" size={14} color={colors.inkMuted} />
          </Pressable>
        </View>

        {ROWS.map(r => (
          <View key={r.k} style={s.row}>
            <T v="small" color={colors.inkFaint} style={s.key}>
              {r.k}
            </T>
            <View style={s.flex}>
              <T v="small">{r.v}</T>
              {r.sub && (
                <T v="small" color={colors.inkFaint}>
                  {r.sub}
                </T>
              )}
            </View>
            <Icon name="chevron" size={12} color={colors.inkFaint} />
          </View>
        ))}

        <View style={s.lines}>
          <View style={s.between}>
            <T v="small" color={colors.inkMuted}>
              Deep Sleep Reset · 6 weeks
            </T>
            <T v="small" color={colors.inkMuted}>
              AED 590.00
            </T>
          </View>
          <View style={s.between}>
            <T v="small" color={colors.inkMuted}>
              Covered by Meridian Group
            </T>
            <T v="small" color={colors.teal}>
              − AED 472.00
            </T>
          </View>
          <View style={[s.between, s.total]}>
            <T>You pay</T>
            <T v="heading">AED 118.00</T>
          </View>
        </View>

        {paid ? (
          <View style={s.done}>
            <Icon name="check" size={18} color={colors.teal} />
            <T color={colors.teal}>
              Booked. Sample checkout, no payment taken.
            </T>
          </View>
        ) : (
          <PrimaryButton label="Pay AED 118.00" onPress={() => setPaid(true)} />
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  close: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  key: { width: 64 },
  lines: {
    gap: 8,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  total: { marginTop: 4 },
  done: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    justifyContent: 'center',
    minHeight: 52,
  },
});
