export type NguFacultyId = 'liberal' | 'management' | 'sports' | 'language' | 'rehab';
export type TuitionDayBasis = 'calendar' | 'class_days';

export interface NguFacultyPreset {
  id: NguFacultyId;
  label: string;
  annualTuition: number;
}

export const NGU_FACULTY_PRESETS: readonly NguFacultyPreset[] = [
  { id: 'liberal', label: '経済・現社・商・法', annualTuition: 1_030_000 },
  { id: 'management', label: '経営学部', annualTuition: 1_040_000 },
  { id: 'sports', label: 'スポーツ健康学部', annualTuition: 1_120_000 },
  { id: 'language', label: '外国語・国際文化', annualTuition: 1_140_000 },
  { id: 'rehab', label: 'リハビリテーション', annualTuition: 1_550_000 },
] as const;

export interface SkippedClassEntry {
  key: string;
  date: string;
  courseId: string;
  courseTitle: string;
  period: number;
  dayClassCount: number;
  recordedAt: string;
}

export interface TuitionSettings {
  facultyId: NguFacultyId;
  dayBasis: TuitionDayBasis;
}

const ENTRIES_STORAGE_PREFIX = 'nexgu-skipped-classes-v1:';
const SETTINGS_STORAGE_PREFIX = 'nexgu-tuition-settings-v1:';

export function detectNguFacultyId(department?: string): NguFacultyId {
  const dept = department || '';
  if (/リハビリ/.test(dept)) return 'rehab';
  if (/外国語|国際文化/.test(dept)) return 'language';
  if (/スポーツ/.test(dept)) return 'sports';
  if (/経営/.test(dept)) return 'management';
  return 'liberal';
}

export function getFacultyPreset(facultyId: NguFacultyId): NguFacultyPreset {
  return NGU_FACULTY_PRESETS.find((f) => f.id === facultyId) || NGU_FACULTY_PRESETS[0];
}

export function getBasisDays(dayBasis: TuitionDayBasis, year = new Date().getFullYear()): number {
  if (dayBasis === 'class_days') return 150;
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return isLeap ? 366 : 365;
}

export function getDailyTuition(annualTuition: number, dayBasis: TuitionDayBasis, year = new Date().getFullYear()): number {
  return annualTuition / getBasisDays(dayBasis, year);
}

export function getClassTuitionCost(
  annualTuition: number,
  dayBasis: TuitionDayBasis,
  dayClassCount: number,
  year = new Date().getFullYear()
): number {
  const daily = getDailyTuition(annualTuition, dayBasis, year);
  return Math.round(daily / Math.max(1, dayClassCount));
}

export function buildSkippedEntryKey(dateIso: string, courseId: string): string {
  return `${dateIso}:${courseId}`;
}

export function loadSkippedEntries(loginId?: string): SkippedClassEntry[] {
  try {
    const raw = localStorage.getItem(`${ENTRIES_STORAGE_PREFIX}${loginId || 'default'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SkippedClassEntry =>
        Boolean(item) &&
        typeof item.key === 'string' &&
        typeof item.date === 'string' &&
        typeof item.courseId === 'string' &&
        typeof item.courseTitle === 'string' &&
        typeof item.dayClassCount === 'number' &&
        item.dayClassCount >= 1
    );
  } catch {
    return [];
  }
}

export function saveSkippedEntries(entries: SkippedClassEntry[], loginId?: string) {
  try {
    localStorage.setItem(`${ENTRIES_STORAGE_PREFIX}${loginId || 'default'}`, JSON.stringify(entries));
  } catch {
    // Ignore storage errors
  }
}

export function loadTuitionSettings(loginId?: string, department?: string): TuitionSettings {
  const defaultFaculty = detectNguFacultyId(department);
  try {
    const raw = localStorage.getItem(`${SETTINGS_STORAGE_PREFIX}${loginId || 'default'}`);
    if (!raw) return { facultyId: defaultFaculty, dayBasis: 'calendar' };
    const parsed = JSON.parse(raw) as Partial<TuitionSettings>;
    const validFaculty = NGU_FACULTY_PRESETS.some((f) => f.id === parsed.facultyId)
      ? (parsed.facultyId as NguFacultyId)
      : defaultFaculty;
    const validBasis: TuitionDayBasis =
      parsed.dayBasis === 'class_days' ? 'class_days' : 'calendar';
    return { facultyId: validFaculty, dayBasis: validBasis };
  } catch {
    return { facultyId: defaultFaculty, dayBasis: 'calendar' };
  }
}

export function saveTuitionSettings(settings: TuitionSettings, loginId?: string) {
  try {
    localStorage.setItem(`${SETTINGS_STORAGE_PREFIX}${loginId || 'default'}`, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function formatNegativeYen(amount: number): string {
  const rounded = Math.max(0, Math.round(amount));
  if (rounded === 0) return '¥0';
  return `-¥${rounded.toLocaleString('ja-JP')}`;
}
