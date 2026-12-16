import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../components/Icon';
import { Orb } from '../components/ui';
import { colors, radius } from '../theme';

const META: Record<string, { label: string; icon?: IconName }> = {
  Today: { label: 'Today', icon: 'home' },
  BioTwin: { label: 'BioTwin' },
  Menu: { label: 'Menu', icon: 'menu' },
};

// Floating pill tab bar from the slides; BioTwin uses the twin orb.
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.wrap, { bottom: Math.max(insets.bottom, 12) }]}>
      <View style={s.bar}>
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const m = META[route.name];
          const color = focused ? colors.ink : colors.inkFaint;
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
              {m.icon ? (
                <Icon name={m.icon} size={18} color={color} />
              ) : (
                <Orb size={20} id="tab-orb" />
              )}
              <Text style={[s.label, { color }]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  bar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(24,27,30,0.96)',
    borderRadius: radius.pill,
    padding: 5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: 54,
    borderRadius: radius.pill,
  },
  itemOn: { backgroundColor: 'rgba(255,255,255,0.08)' },
  label: { fontSize: 10, fontWeight: '500' },
});
