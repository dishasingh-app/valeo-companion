import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  Appearance,
  Platform,
  StyleSheet,
  useColorScheme,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { palettes, type Colors, type ThemeName } from './palettes';

export { overPhoto, scrim } from './palettes';
export type { Colors, ThemeName } from './palettes';

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

type Weight = 'light' | 'regular' | 'medium' | 'semibold';

const FAMILY: Record<Weight, string> = {
  light: 'Poppins-Light',
  regular: 'Poppins-Regular',
  medium: 'Poppins-Medium',
  semibold: 'Poppins-SemiBold',
};
const WEIGHT = {
  light: '300',
  regular: '400',
  medium: '500',
  semibold: '600',
} as const;

/**
 * Poppins, the customer app's font. Bundled for Android only so far
 * (android/app/src/main/assets/fonts); iOS uses the system font.
 */
export function font(weight: Weight): {
  fontFamily?: string;
  fontWeight?: (typeof WEIGHT)[Weight];
} {
  return Platform.OS === 'android'
    ? { fontFamily: FAMILY[weight] }
    : { fontWeight: WEIGHT[weight] };
}

const typographyFor = (name: ThemeName) => {
  const strong = name === 'night' ? 'medium' : 'semibold';
  return {
    display: {
      ...font(name === 'night' ? 'light' : 'semibold'),
      fontSize: 66,
      lineHeight: 76,
      letterSpacing: -3,
    },
    title: {
      ...font(strong),
      fontSize: name === 'night' ? 27 : 25,
      lineHeight: 33,
      letterSpacing: -0.5,
    },
    heading: { ...font('semibold'), fontSize: 18, lineHeight: 25 },
    strong: { ...font('semibold'), fontSize: 15, lineHeight: 21 },
    body: { ...font('regular'), fontSize: 15, lineHeight: 22 },
    small: { ...font('regular'), fontSize: 13, lineHeight: 19 },
    label: { ...font('semibold'), fontSize: 13, lineHeight: 18 },
  } satisfies Record<string, TextStyle>;
};

const radiusFor = (name: ThemeName) => ({
  sm: 12,
  md: name === 'night' ? 22 : 18,
  lg: 28,
  input: 16,
  button: name === 'night' ? 999 : 14,
  pill: 999,
});

export type TextVariant = keyof ReturnType<typeof typographyFor>;

export type Theme = {
  name: ThemeName;
  isNight: boolean;
  colors: Colors;
  radius: ReturnType<typeof radiusFor>;
  typography: ReturnType<typeof typographyFor>;
};

const themeFor = (name: ThemeName): Theme => ({
  name,
  isNight: name === 'night',
  colors: palettes[name],
  radius: radiusFor(name),
  typography: typographyFor(name),
});

export const themes: Record<ThemeName, Theme> = {
  night: themeFor('night'),
  day: themeFor('day'),
};

/** What the user picked: follow the phone, or always one look. */
export type ThemePreference = 'system' | 'light' | 'dark';

const KEY = 'valeo/theme';

const isPreference = (v: unknown): v is ThemePreference =>
  v === 'system' || v === 'light' || v === 'dark';

type Ctx = {
  theme: Theme;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
};

const ThemeContext = createContext<Ctx>({
  theme: themes.night,
  preference: 'system',
  setPreference: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setStored] = useState<ThemePreference | null>(null);
  const system = useColorScheme();

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .catch(() => null)
      .then(v => setStored(isPreference(v) ? v : 'system'));
  }, []);

  // Android draws alerts, the keyboard and the navigation buttons itself: tell
  // it which look is on, so those match a choice that differs from the phone's.
  useEffect(() => {
    if (preference) {
      Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
    }
  }, [preference]);

  const scheme = preference === 'system' ? system : preference;
  const value = useMemo<Ctx>(
    () => ({
      theme: scheme === 'light' ? themes.day : themes.night,
      preference: preference ?? 'system',
      setPreference: p => {
        setStored(p);
        AsyncStorage.setItem(KEY, p).catch(() => {});
      },
    }),
    [scheme, preference],
  );

  // Wait for the stored choice, so the wrong look never flashes at launch.
  if (!preference) return null;
  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext).theme;

export function useThemePreference() {
  const { preference, setPreference } = useContext(ThemeContext);
  return { preference, setPreference };
}

type Styles = Record<string, ViewStyle | TextStyle | ImageStyle>;

/** StyleSheet.create that depends on the theme; each look is built once. */
export function makeStyles<T extends Styles>(build: (t: Theme) => T) {
  const cache: Partial<Record<ThemeName, T>> = {};
  return function useStyles(): T {
    const theme = useTheme();
    return (cache[theme.name] ??= StyleSheet.create(build(theme)) as T);
  };
}
