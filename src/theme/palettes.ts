// The app's two looks, from the "Valeo Companion design directions" canvas:
// Contour Night (dark) and Daybreak (light). Both are built on the Valeo
// customer app's yellow and navy. Screens read colours only from here.

export type ThemeName = 'night' | 'day';

const night = {
  background: '#061827',
  /** Cards. */
  surface: '#0D2740',
  /** Cards that hold a list or a form: the same as surface at night. */
  plain: '#0D2740',
  surfaceRaised: '#16385A',
  border: '#23486B',

  ink: '#F8F5EC',
  inkMuted: '#A6B9CA',

  /** Valeo yellow: buttons and the one thing to look at. */
  accent: '#FEB903',
  onAccent: '#0A2943',
  /** Yellow that is readable as text on this theme's surfaces. */
  accentText: '#FED056',
  /** A selected answer. */
  selected: '#16385A',

  positive: '#5FD3BF',
  warning: '#FFAE70',
  danger: '#FF8C8C',

  icon: '#FEB903',
  iconBg: '#16385A',
  track: '#1D4266',

  chart: '#FEB903',
  chartBand: '#16385A',
  figure: '#FEB903',

  /** The coloured block at the top of a screen (none at night). */
  header: '#061827',
  onHeader: '#F8F5EC',
  onHeaderMuted: '#A6B9CA',
  /** Small panels on that block. */
  onHeaderPanel: '#0D2740',
  /** Contour lines behind content, and around the orb. */
  motif: '#1B3D5E',
  rings: '#FEB903',
  orbFill: '#0D2740',

  sleepDeep: '#5B8DEF',
  sleepLight: '#8CC6FF',
  sleepRem: '#5FD3BF',
  sleepAwake: '#FFAE70',
};

export type Colors = typeof night;

const day: Colors = {
  background: '#FFFFFF',
  surface: '#FFFAEB',
  plain: '#FFFFFF',
  surfaceRaised: '#FFE9B1',
  border: '#EADFC2',

  ink: '#0E3A5E',
  inkMuted: '#566470',

  accent: '#FEB903',
  onAccent: '#0E3A5E',
  accentText: '#7A5900',
  selected: '#FFE9B1',

  positive: '#006776',
  warning: '#9A4A00',
  danger: '#B43839',

  icon: '#0E3A5E',
  iconBg: '#FFE9B1',
  track: '#F3EAD0',

  chart: '#0E3A5E',
  chartBand: '#FFE9B1',
  figure: '#0E3A5E',

  header: '#FEB903',
  onHeader: '#0E3A5E',
  onHeaderMuted: '#0E3A5E',
  onHeaderPanel: '#FFF8E6',
  motif: '#D99B00',
  rings: '#B48302',
  orbFill: '#FEB903',

  sleepDeep: '#0E3A5E',
  sleepLight: '#5B9BD5',
  sleepRem: '#0091A6',
  sleepAwake: '#E08A00',
};

export const palettes: Record<ThemeName, Colors> = { night, day };

/** Text over a photo or the live camera: the same in both themes. */
export const overPhoto = {
  panel: 'rgba(6,24,39,0.78)',
  ink: '#FFFFFF',
  inkMuted: '#D5E0E9',
};

/** Behind a bottom sheet. */
export const scrim = 'rgba(6,24,39,0.62)';
