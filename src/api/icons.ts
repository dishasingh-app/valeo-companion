import type { IconName } from '../components/Icon';

// The server sends icon names from its web app. Most exist in Icon.tsx; these
// four don't yet, so they map to the closest one (as ANDROID_NOTES.md suggests).
const ALIASES: Record<string, IconName> = {
  cup: 'sun',
  lungs: 'wave',
  meal: 'spark',
  drop: 'flask',
  coach: 'person',
  test: 'flask',
  brain: 'spark',
  fitness: 'walk',
  metabolic: 'flame',
  recovery: 'bed',
  sleep: 'moon',
};

const KNOWN = new Set<string>([
  'home',
  'person',
  'path',
  'back',
  'chevron',
  'check',
  'sun',
  'walk',
  'pill',
  'moon',
  'heart',
  'mic',
  'wave',
  'plus',
  'history',
  'ring',
  'phone',
  'scan',
  'list',
  'spark',
  'flask',
  'close',
  'captions',
  'video',
  'bed',
  'gift',
  'flame',
  'watch',
  'bluetooth',
  'menu',
  'shield',
  'doc',
  'info',
  'bell',
  'help',
  'logout',
]);

export function toIcon(
  name: string | null | undefined,
  fallback: IconName = 'spark',
): IconName {
  if (!name) return fallback;
  if (KNOWN.has(name)) return name as IconName;
  return ALIASES[name] ?? fallback;
}
