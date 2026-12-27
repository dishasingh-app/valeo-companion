import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, IconCircle, SmallButton, T } from './ui';
import { colors } from '../theme';
import { toIcon } from '../api/icons';
import type { ValeoItem } from '../api/valeoBusinessApi';

/** What the card shows; the voice server sends these without a numeric price. */
export type ValeoCardItem = Omit<ValeoItem, 'price'>;

/** A Valeo coach session or blood test suggested in a conversation (chat or voice). */
export function ValeoItemCard({
  item,
  onPress,
}: {
  item: ValeoCardItem;
  onPress: () => void;
}) {
  const color = item.tone === 'orange' ? colors.orange : colors.teal;
  return (
    <Card style={s.card} onPress={onPress}>
      <IconCircle name={toIcon(item.icon, 'flask')} size={44} color={color} />
      <View style={s.flex}>
        <T v="small" color={color}>
          {item.kicker}
        </T>
        <T>{item.title}</T>
        <T v="small" color={colors.inkFaint}>
          {item.priceLabel || item.detail}
        </T>
      </View>
      <SmallButton label={item.cta || 'Open'} onPress={onPress} />
    </Card>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
});
