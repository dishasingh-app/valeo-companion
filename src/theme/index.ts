// Design tokens taken from the "Valeo for Work" employee-app slides (2–5):
// near-black surfaces, white pill buttons, a teal glow accent and warm
// orange for streaks and warnings. Screens read colours only from here.

export const colors = {
  background: '#050607',
  surface: '#121517',
  surfaceRaised: '#1B1F22',
  border: '#24292D',
  ink: '#F3F5F6',
  inkMuted: '#8C959B',
  inkFaint: '#5A6268',
  teal: '#7FD8D0',
  tealDeep: '#2C6F6E',
  orange: '#E38B4F',
  danger: '#E5624F',
  buttonBg: '#F4F4F2',
  buttonInk: '#0A0B0C',
  // Score colours (Recovery / Sleep / Activity)
  recovery: '#F4F4F2',
  sleep: '#9FB6FF',
  activity: '#E38B4F',
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;

export const typography = {
  display: { fontSize: 64, fontWeight: '300' as const, letterSpacing: -2 },
  title: {
    fontSize: 30,
    fontWeight: '400' as const,
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  heading: { fontSize: 18, fontWeight: '500' as const, lineHeight: 24 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 21 },
  small: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18 },
  label: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 1.2 },
};

export const theme = { colors, spacing, radius, typography };
export type Theme = typeof theme;
