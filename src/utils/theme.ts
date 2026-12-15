import type { ResolvedThemeId, ThemeMode } from '../types';

export interface ThemeMeta {
  id: ThemeMode;
  label: string;
  description: string;
  polarity: 'light' | 'dark' | 'auto';
  swatchBg: string;
  swatchInk: string;
  metaColor?: string;
}

export const THEME_OPTIONS: ThemeMeta[] = [
  {
    id: 'auto',
    label: 'オート',
    description: '時間帯で自動切替',
    polarity: 'auto',
    swatchBg: 'linear-gradient(135deg, #faf7f2 50%, #171412 50%)',
    swatchInk: '#09090b',
  },
  {
    id: 'light',
    label: 'ライト',
    description: '白基調のモノクロ',
    polarity: 'light',
    swatchBg: '#ffffff',
    swatchInk: '#09090b',
    metaColor: '#ffffff',
  },
  {
    id: 'paper',
    label: 'ペーパー',
    description: '温かみのある生成り',
    polarity: 'light',
    swatchBg: '#f7f3eb',
    swatchInk: '#1c1917',
    metaColor: '#fdfbf7',
  },
  {
    id: 'sage',
    label: 'セージ',
    description: '落ち着いた薄緑',
    polarity: 'light',
    swatchBg: '#e2ece5',
    swatchInk: '#13251c',
    metaColor: '#f7faf8',
  },
  {
    id: 'orange',
    label: 'オレンジ',
    description: '温かみのあるオレンジ基調',
    polarity: 'light',
    swatchBg: '#ea580c',
    swatchInk: '#fffaf5',
    metaColor: '#fffaf5',
  },
  {
    id: 'dark',
    label: 'ダーク',
    description: '黒基調のモノクロ',
    polarity: 'dark',
    swatchBg: '#09090b',
    swatchInk: '#fafafa',
    metaColor: '#050506',
  },
  {
    id: 'dusk',
    label: 'ダスク',
    description: '夕暮れのウォームダーク',
    polarity: 'dark',
    swatchBg: '#241e1a',
    swatchInk: '#f6efe6',
    metaColor: '#120f0d',
  },
  {
    id: 'navy',
    label: 'ミッドナイト',
    description: '深いネイビーダーク',
    polarity: 'dark',
    swatchBg: '#151f33',
    swatchInk: '#f1f5f9',
    metaColor: '#070c17',
  },
];

const VALID_THEME_IDS = new Set<string>(THEME_OPTIONS.map((t) => t.id));

export function parseSavedTheme(raw: string | null): ThemeMode {
  if (raw && VALID_THEME_IDS.has(raw)) {
    return raw as ThemeMode;
  }
  return 'light';
}

export function resolveThemeByTime(now: Date = new Date()): {
  resolved: ResolvedThemeId;
  periodLabel: string;
} {
  const hour = now.getHours();
  if (hour >= 5 && hour < 11) return { resolved: 'paper', periodLabel: '朝' };
  if (hour >= 11 && hour < 17) return { resolved: 'light', periodLabel: '昼' };
  if (hour >= 17 && hour < 21) return { resolved: 'dusk', periodLabel: '夕方' };
  return { resolved: 'dark', periodLabel: '夜' };
}

export interface ResolvedTheme {
  resolved: ResolvedThemeId;
  polarity: 'light' | 'dark';
  metaColor: string;
  label: string;
  periodLabel?: string;
}

export function resolveTheme(mode: ThemeMode, now: Date = new Date()): ResolvedTheme {
  if (mode === 'auto') {
    const { resolved, periodLabel } = resolveThemeByTime(now);
    const meta = THEME_OPTIONS.find((t) => t.id === resolved)!;
    return {
      resolved,
      polarity: meta.polarity === 'dark' ? 'dark' : 'light',
      metaColor: meta.metaColor || '#ffffff',
      label: meta.label,
      periodLabel,
    };
  }
  const meta = THEME_OPTIONS.find((t) => t.id === mode) || THEME_OPTIONS[1];
  return {
    resolved: mode as ResolvedThemeId,
    polarity: meta.polarity === 'dark' ? 'dark' : 'light',
    metaColor: meta.metaColor || '#ffffff',
    label: meta.label,
  };
}

export function getTimeGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 11) return 'おはようございます';
  if (hour >= 11 && hour < 17) return 'こんにちは';
  if (hour >= 17 && hour < 22) return 'こんばんは';
  return 'おつかれさまです';
}
