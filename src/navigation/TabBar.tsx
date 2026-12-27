import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../components/Icon';
import { font, makeStyles, useTheme } from '../theme';

const META: Record<string, { label: string; icon: IconName }> = {
  Today: { label: 'Today', icon: 'home' },
  BioTwin: { label: 'BioTwin', icon: 'spark' },
  Menu: { label: 'Menu', icon: 'menu' },
};

// A floating pill at night; a full-width bar with a yellow marker by day.
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { colors, isNight } = useTheme();
  const s = useStyles();
  return (
    <View
      style={[
        s.wrap,
        isNight
          ? { bottom: Math.max(insets.bottom, 12) }
          : { paddingBottom: insets.bottom },
      ]}
    >
      <View style={s.bar}>
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const m = META[route.name];
          const color = !focused
            ? colors.inkMuted
            : isNight
            ? colors.accent
            : colors.ink;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={m.label}
              onPress={() => {
                const e = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !e.defaultPrevented) {
                  navigation.navigate(route.name);
                }
              }}
              style={[s.item, focused && s.itemOn]}
            >
              {focused && !isNight ? <View style={s.marker} /> : null}
              <Icon name={m.icon} size={20} color={color} />
              <Text style={[s.label, { color }]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, isNight }) => ({
  wrap: isNight
    ? { position: 'absolute', left: 16, right: 16 }
    : {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: colors.plain,
        borderTopWidth: 1,
        borderTopColor: colors.border,
      },
  bar: isNight
    ? {
        flexDirection: 'row',
        gap: 4,
        padding: 6,
        borderRadius: 32,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
      }
    : { flexDirection: 'row', paddingHorizontal: 12 },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: isNight ? 52 : 60,
    borderRadius: isNight ? 26 : 0,
  },
  itemOn: isNight ? { backgroundColor: colors.surfaceRaised } : {},
  marker: {
    position: 'absolute',
    top: -1,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: colors.accent,
  },
  label: { ...font('semibold'), fontSize: 12, lineHeight: 16 },
}));
