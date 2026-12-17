import { DAY_META } from '../data/scheduleMeta';
import type { CourseDetailData, CourseItem, DayKey } from '../types';

export type NguFacultyId = 'liberal' | 'management' | 'sports' | 'language' | 'rehab';

export const TUITION_BASIS_DAYS = 150;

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

export interface TuitionSettings {
  facultyId: NguFacultyId;
}

export interface CourseAbsenceLoss {
  key: string;
  courseTitle: string;
  dayLabel: string;
  dayClassCount: number;
  absentCount: number;
  absentDates: string[];
  perAbsenceCost: number;
  totalLoss: number;
  exactFromDetail: boolean;
}

const SETTINGS_STORAGE_PREFIX = 'nexgu-tuition-settings-v1:';
const WEEKDAY_BY_JS_DAY: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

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

export function getDailyTuition(annualTuition: number): number {
  return annualTuition / TUITION_BASIS_DAYS;
}

export function getClassTuitionCost(annualTuition: number, dayClassCount: number): number {
  const daily = getDailyTuition(annualTuition);
  return Math.round(daily / Math.max(1, dayClassCount));
}

export function loadTuitionSettings(loginId?: string, department?: string): TuitionSettings {
  const defaultFaculty = detectNguFacultyId(department);
  try {
    const raw = localStorage.getItem(`${SETTINGS_STORAGE_PREFIX}${loginId || 'default'}`);
    if (!raw) return { facultyId: defaultFaculty };
    const parsed = JSON.parse(raw) as Partial<TuitionSettings>;
    const validFaculty = NGU_FACULTY_PRESETS.some((f) => f.id === parsed.facultyId)
      ? (parsed.facultyId as NguFacultyId)
      : defaultFaculty;
    return { facultyId: validFaculty };
  } catch {
    return { facultyId: defaultFaculty };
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

function getCourseGroupKey(course: CourseItem): string {
  if (course.url) {
    const idMatch = course.url.match(/[?&]jugyou_id=([^&#]+)/i);
    if (idMatch) return `id:${decodeURIComponent(idMatch[1])}`;
    return `url:${course.url}`;
  }
  return `meta:${course.title}|${course.instructor}`;
}

function inferDayKeyFromShortDate(dateStr: string, candidateDays: DayKey[]): DayKey | null {
  const m = dateStr.match(/^(?:(\d{4})[\/.-])?(\d{1,2})[\/.-](\d{1,2})$/);
  if (!m) return null;
  const now = new Date();
  const month = Number(m[2]);
  const day = Number(m[3]);
  let year = m[1] ? Number(m[1]) : now.getFullYear();
  if (!m[1]) {
    // Handle academic-year boundary (Jan-Mar when current month is Apr-Dec, or vice versa)
    if (now.getMonth() >= 3 && month <= 2) year += 1;
    else if (now.getMonth() <= 2 && month >= 4) year -= 1;
  }
  const dt = new Date(year, month - 1, day);
  if (Number.isNaN(dt.getTime())) return null;
  const wk = WEEKDAY_BY_JS_DAY[dt.getDay()];
  return candidateDays.includes(wk) ? wk : null;
}

export function calculateAttendanceLosses(
  courses: CourseItem[],
  courseDetailCache: Record<string, CourseDetailData>,
  annualTuition: number
): {
  items: CourseAbsenceLoss[];
  totalAbsentCount: number;
  totalWastedYen: number;
} {
  const dayCounts: Record<DayKey, number> = {
    mon: 0,
    tue: 0,
    wed: 0,
    thu: 0,
    fri: 0,
    sat: 0,
    sun: 0,
  };
  for (const c of courses) {
    dayCounts[c.day] = (dayCounts[c.day] || 0) + 1;
  }

  const grouped = new Map<string, { course: CourseItem; days: DayKey[] }>();
  for (const c of courses) {
    const key = getCourseGroupKey(c);
    const existing = grouped.get(key);
    if (existing) {
      if (!existing.days.includes(c.day)) existing.days.push(c.day);
    } else {
      grouped.set(key, { course: c, days: [c.day] });
    }
  }

  const items: CourseAbsenceLoss[] = [];
  let totalAbsentCount = 0;
  let totalWastedYen = 0;

  for (const [key, { course, days }] of grouped.entries()) {
    const detail = course.url ? courseDetailCache[course.url] : undefined;
    const avgDayClassCount =
      days.reduce((sum, d) => sum + Math.max(1, dayCounts[d] || 1), 0) / Math.max(1, days.length);
    const roundedDayClassCount = Math.max(1, Math.round(avgDayClassCount));
    const dayLabel = days
      .map((d) => DAY_META.find((m) => m.key === d)?.short || d)
      .join('・');

    const hasRecordedDetail = Boolean(
      detail?.attendance?.some((entry) => entry.status !== 'unrecorded')
    );

    if (hasRecordedDetail && detail) {
      const absentEntries = detail.attendance.filter((entry) => entry.status === 'absent');
      if (absentEntries.length === 0) continue;

      let courseLoss = 0;
      const absentDates: string[] = [];
      for (const entry of absentEntries) {
        if (entry.date) absentDates.push(entry.date);
        const matchedDay =
          days.length === 1 ? days[0] : inferDayKeyFromShortDate(entry.date, days);
        const dayClassCount = matchedDay
          ? Math.max(1, dayCounts[matchedDay] || 1)
          : avgDayClassCount;
        courseLoss += getClassTuitionCost(annualTuition, dayClassCount);
      }
      const perAbsenceCost = Math.round(courseLoss / absentEntries.length);

      items.push({
        key,
        courseTitle: course.title,
        dayLabel,
        dayClassCount: roundedDayClassCount,
        absentCount: absentEntries.length,
        absentDates,
        perAbsenceCost,
        totalLoss: courseLoss,
        exactFromDetail: true,
      });
      totalAbsentCount += absentEntries.length;
      totalWastedYen += courseLoss;
      continue;
    }

    const fallbackAbsent =
      course.totalSessions > 0 ? Math.max(0, course.totalSessions - course.attendedCount) : 0;
    if (fallbackAbsent <= 0) continue;

    const perAbsenceCost = getClassTuitionCost(annualTuition, avgDayClassCount);
    const courseLoss = fallbackAbsent * perAbsenceCost;

    items.push({
      key,
      courseTitle: course.title,
      dayLabel,
      dayClassCount: roundedDayClassCount,
      absentCount: fallbackAbsent,
      absentDates: [],
      perAbsenceCost,
      totalLoss: courseLoss,
      exactFromDetail: false,
    });
    totalAbsentCount += fallbackAbsent;
    totalWastedYen += courseLoss;
  }

  items.sort((a, b) => b.totalLoss - a.totalLoss);
  return { items, totalAbsentCount, totalWastedYen };
}
