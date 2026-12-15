import type { ThemeAppearance, ThemeColorId } from '../types';

export interface ThemeColorMeta {
  id: ThemeColorId;
  label: string;
  swatchLight: string;
  swatchDark: string;
  metaLight: string;
  metaDark: string;
}

export const THEME_COLOR_OPTIONS: ThemeColorMeta[] = [
  {
    id: 'mono',
    label: 'モノクロ',
    swatchLight: '#ffffff',
    swatchDark: '#09090b',
    metaLight: '#ffffff',
    metaDark: '#050506',
  },
  {
    id: 'paper',
    label: 'ペーパー',
    swatchLight: '#f7f3eb',
    swatchDark: '#241e1a',
    metaLight: '#fdfbf7',
    metaDark: '#120f0d',
  },
  {
    id: 'sage',
    label: 'セージ',
    swatchLight: '#dbeae0',
    swatchDark: '#152a1f',
    metaLight: '#f7faf8',
    metaDark: '#09120d',
  },
  {
    id: 'orange',
    label: 'オレンジ',
    swatchLight: '#fb923c',
    swatchDark: '#c2410c',
    metaLight: '#fffaf5',
    metaDark: '#160d06',
  },
  {
    id: 'navy',
    label: 'ネイビー',
    swatchLight: '#dbeafe',
    swatchDark: '#151f33',
    metaLight: '#f4f7fc',
    metaDark: '#070c17',
  },
];

export const THEME_APPEARANCE_OPTIONS: { id: ThemeAppearance; label: string }[] = [
  { id: 'light', label: 'ライト' },
  { id: 'dark', label: 'ダーク' },
  { id: 'auto', label: 'オート' },
];

const VALID_COLORS = new Set<string>(THEME_COLOR_OPTIONS.map((c) => c.id));
const VALID_APPEARANCES = new Set<string>(['light', 'dark', 'auto']);

export function parseSavedThemeColor(
  savedColor: string | null,
  legacyTheme?: string | null
): ThemeColorId {
  if (savedColor && VALID_COLORS.has(savedColor)) {
    return savedColor as ThemeColorId;
  }
  switch (legacyTheme) {
    case 'paper':
    case 'dusk':
      return 'paper';
    case 'sage':
      return 'sage';
    case 'orange':
      return 'orange';
    case 'navy':
      return 'navy';
    default:
      return 'mono';
  }
}

export function parseSavedThemeAppearance(
  savedAppearance: string | null,
  legacyTheme?: string | null
): ThemeAppearance {
  if (savedAppearance && VALID_APPEARANCES.has(savedAppearance)) {
    return savedAppearance as ThemeAppearance;
  }
  switch (legacyTheme) {
    case 'dark':
    case 'dusk':
    case 'navy':
      return 'dark';
    case 'auto':
      return 'auto';
    default:
      return 'light';
  }
}

export function resolvePolarityByTime(now: Date = new Date()): {
  polarity: 'light' | 'dark';
  periodLabel: string;
} {
  const hour = now.getHours();
  if (hour >= 5 && hour < 17) {
    return { polarity: 'light', periodLabel: hour < 11 ? '朝' : '昼' };
  }
  return { polarity: 'dark', periodLabel: hour < 21 ? '夕方' : '夜' };
}

export interface ResolvedTheme {
  color: ThemeColorId;
  polarity: 'light' | 'dark';
  metaColor: string;
  label: string;
  periodLabel?: string;
}

export function resolveThemeConfig(
  color: ThemeColorId,
  appearance: ThemeAppearance,
  now: Date = new Date()
): ResolvedTheme {
  const meta =
    THEME_COLOR_OPTIONS.find((t) => t.id === color) || THEME_COLOR_OPTIONS[0];
  let polarity: 'light' | 'dark';
  let periodLabel: string | undefined;
  if (appearance === 'auto') {
    const byTime = resolvePolarityByTime(now);
    polarity = byTime.polarity;
    periodLabel = byTime.periodLabel;
  } else {
    polarity = appearance;
  }
  return {
    color: meta.id,
    polarity,
    metaColor: polarity === 'dark' ? meta.metaDark : meta.metaLight,
    label: `${meta.label}（${polarity === 'dark' ? 'ダーク' : 'ライト'}）`,
    periodLabel,
  };
}

export function getTimeGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 11) return 'おはようございます';
  if (hour >= 11 && hour < 18) return 'こんにちは';
  return 'こんばんは';
}
