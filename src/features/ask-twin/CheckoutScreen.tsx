import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { IconButton, PrimaryButton, T } from '../../components/ui';
import { Icon, type IconName } from '../../components/Icon';
import { makeStyles, scrim, spacing, useTheme } from '../../theme';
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
  const { colors } = useTheme();
  const s = useStyles();
  const [paid, setPaid] = useState(false);
  return (
    <View style={s.root}>
      <Pressable
        style={s.flex}
        onPress={navigation.goBack}
        accessibilityLabel="Close"
      />
      <View style={s.sheet}>
        <View style={s.grip} />
        <View style={s.between}>
          <T v="heading">Checkout</T>
          <IconButton name="close" label="Close" onPress={navigation.goBack} />
        </View>

        {ROWS.map(r => (
          <View key={r.k} style={s.row}>
            <T v="small" color={colors.inkMuted} style={s.key}>
              {r.k}
            </T>
            <View style={s.flex}>
              <T v="small">{r.v}</T>
              {r.sub && (
                <T v="small" color={colors.inkMuted}>
                  {r.sub}
                </T>
              )}
            </View>
            <Icon name="chevron" size={12} color={colors.inkMuted} />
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
            <T v="small" color={colors.positive}>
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
            <Icon name="check" size={18} color={colors.positive} />
            <T color={colors.positive}>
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

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: scrim },
  flex: { flex: 1 },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheet: {
    backgroundColor: colors.plain,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: spacing.xl + 8,
    gap: spacing.md,
  },
  grip: {
    width: 44,
    height: 5,
    borderRadius: 5,
    alignSelf: 'center',
    backgroundColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  key: { width: 64 },
  lines: {
    gap: 8,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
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
}));
