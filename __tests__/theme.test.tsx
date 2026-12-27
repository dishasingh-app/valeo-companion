import React from 'react';
import { Appearance, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ThemeProvider,
  useTheme,
  useThemePreference,
  type ThemePreference,
} from '../src/theme';
import { palettes, type Colors, type ThemeName } from '../src/theme/palettes';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT_ON: [keyof Colors, (keyof Colors)[]][] = [
  ['ink', ['background', 'surface', 'plain', 'surfaceRaised', 'selected']],
  ['inkMuted', ['background', 'surface', 'plain']],
  ['accentText', ['background', 'surface', 'plain']],
  ['positive', ['background', 'surface', 'plain']],
  ['warning', ['background', 'surface', 'plain', 'surfaceRaised']],
  ['danger', ['background', 'surface', 'plain']],
  ['onAccent', ['accent']],
  ['onHeader', ['header', 'onHeaderPanel']],
  ['onHeaderMuted', ['header']],
];

describe.each(Object.keys(palettes) as ThemeName[])('%s palette', name => {
  const c = palettes[name];
  test.each(
    TEXT_ON.flatMap(([ink, grounds]) => grounds.map(g => [ink, g] as const)),
  )('%s is readable on %s', (ink, ground) => {
    expect(contrast(c[ink], c[ground])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('theme choice', () => {
  let pick: (p: ThemePreference) => void;
  function Probe() {
    pick = useThemePreference().setPreference;
    return <Text>{useTheme().name}</Text>;
  }
  const render = async () => {
    let tree!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <ThemeProvider>
          <Probe />
        </ThemeProvider>,
      );
    });
    return () => tree.root.findByType(Text).props.children;
  };

  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  });

  test('is applied, passed to the phone and remembered', async () => {
    const shown = await render();
    await ReactTestRenderer.act(async () => pick('light'));
    expect(shown()).toBe('day');
    expect(Appearance.setColorScheme).toHaveBeenLastCalledWith('light');
    await ReactTestRenderer.act(async () => pick('dark'));
    expect(shown()).toBe('night');

    // Next launch.
    const again = await render();
    expect(again()).toBe('night');
    expect(await AsyncStorage.getItem('valeo/theme')).toBe('dark');
  });

  test('a bad stored value falls back to the phone setting', async () => {
    await AsyncStorage.setItem('valeo/theme', 'purple');
    await render();
    expect(Appearance.setColorScheme).toHaveBeenLastCalledWith('auto');
  });
});
