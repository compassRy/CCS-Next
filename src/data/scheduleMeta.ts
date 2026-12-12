import type { DayKey } from '../types';

export const DAY_META: { key: DayKey; short: string; label: string; en: string }[] = [
  { key: 'mon', short: '月', label: '月曜日', en: 'MON' },
  { key: 'tue', short: '火', label: '火曜日', en: 'TUE' },
  { key: 'wed', short: '水', label: '水曜日', en: 'WED' },
  { key: 'thu', short: '木', label: '木曜日', en: 'THU' },
  { key: 'fri', short: '金', label: '金曜日', en: 'FRI' },
  { key: 'sat', short: '土', label: '土曜日', en: 'SAT' },
  { key: 'sun', short: '日', label: '日曜日', en: 'SUN' },
];

export const PERIOD_TIMES: Record<1 | 2 | 3 | 4 | 5 | 6, { start: string; end: string }> = {
  1: { start: '09:00', end: '10:30' },
  2: { start: '10:45', end: '12:15' },
  3: { start: '13:00', end: '14:30' },
  4: { start: '14:45', end: '16:15' },
  5: { start: '16:30', end: '18:00' },
  6: { start: '18:10', end: '19:40' },
};
