import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  User,
} from 'lucide-react';
import { PERIOD_TIMES } from '../data/scheduleMeta';
import { isDirectCcsSubmissionUrl } from '../utils/ccsLinks';
import { isRecentNotificationDate } from '../utils/dates';
import {
  buildSkippedEntryKey,
  formatNegativeYen,
  getClassTuitionCost,
  getFacultyPreset,
  type SkippedClassEntry,
  type TuitionSettings,
} from '../utils/skippedTuition';
import { getTimeGreeting } from '../utils/theme';
import type {
  AppTab,
  AssignmentItem,
  CalendarMonthData,
  CcsMessageItem,
  ClassAlert,
  CourseItem,
  DayKey,
  NoticeItem,
  PortalPayload,
  SurveyItem,
} from '../types';

interface HomeViewProps {
  portal: PortalPayload;
  todayKey: DayKey;
  recentMessageCount?: number;
  latestMessages?: CcsMessageItem[];
  calendar?: CalendarMonthData | null;
  onSelectCourse: (course: CourseItem) => void;
  onSelectNotice: (notice: NoticeItem) => void;
  onSelectMessage?: (msg: CcsMessageItem) => void;
  onToggleAssignment: (id: string) => void;
  onToggleSurvey: (id: string) => void;
  onJumpTab: (tab: AppTab) => void;
  onOpenCalendar?: () => void;
  onOpenLiveLink: (url?: string | null, postback?: { eventTarget: string; eventArgument: string } | null) => void;
  skippedEntries?: SkippedClassEntry[];
  tuitionSettings?: TuitionSettings;
  onToggleSkippedCourse?: (course: CourseItem, dateIso: string, dayClassCount: number) => void;
  onSetSkippedCoursesForDate?: (courses: CourseItem[], dateIso: string, skipAll: boolean) => void;
}

const stagger = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 320, damping: 28 },
  },
};

function alertLabel(type: ClassAlert['type']) {
  if (type === 'cancel') return '休講';
  if (type === 'makeup') return '補講';
  return '教室変更';
}

function fmtShortDate(iso: string) {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[2])}/${Number(m[3])}` : iso;
}

const DAY_KEYS_BY_WEEKDAY: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function parseClockMinutes(hhmm?: string): number | null {
  if (!hhmm) return null;
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return h * 60 + min;
}

export function HomeView({
  portal,
  todayKey,
  recentMessageCount = 0,
  latestMessages = [],
  calendar = null,
  onSelectCourse,
  onSelectNotice,
  onSelectMessage,
  onToggleAssignment,
  onToggleSurvey,
  onJumpTab,
  onOpenCalendar,
  onOpenLiveLink,
  skippedEntries = [],
  tuitionSettings,
  onToggleSkippedCourse,
  onSetSkippedCoursesForDate,
}: HomeViewProps) {
  const [now, setNow] = useState(() => new Date());

  const weekdaysJa = ['日', '月', '火', '水', '木', '金', '土'];
  const dateTag = `${now.getMonth() + 1}月${now.getDate()}日（${weekdaysJa[now.getDay()]}）`;
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const greeting = getTimeGreeting(now);
  const rawName = (portal.profile.name || '').trim();
  const hasRealName = Boolean(rawName) && rawName !== portal.profile.loginId;
  const displayName = hasRealName && !/(さん|様)$/.test(rawName) ? `${rawName}さん` : rawName;
  const greetingText = displayName ? `${greeting}、${displayName}` : greeting;

  const todayCourses = portal.courses
    .filter((c) => c.day === todayKey)
    .sort((a, b) => a.period - b.period);

  const todayWeekdayIdx = DAY_KEYS_BY_WEEKDAY.indexOf(todayKey);
  const baseWeekdayIdx = todayWeekdayIdx >= 0 ? todayWeekdayIdx : now.getDay();

  const fallbackOffset = useMemo(() => {
    if (todayCourses.length > 0) return 0;
    for (let offset = 1; offset <= 7; offset++) {
      const d = DAY_KEYS_BY_WEEKDAY[(baseWeekdayIdx + offset) % 7];
      if (portal.courses.some((c) => c.day === d)) return offset;
    }
    return 0;
  }, [todayCourses.length, baseWeekdayIdx, portal.courses]);

  const [timetableDayOffset, setTimetableDayOffset] = useState<number>(() => fallbackOffset);
  const [timetableSwipeDir, setTimetableSwipeDir] = useState<1 | -1>(1);
  const swipeDragX = useMotionValue(0);
  const swipeTouchRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    locked: 'x' | 'y' | null;
  } | null>(null);
  const suppressSwipeClickRef = useRef(false);

  const activeWeekdayIdx = (baseWeekdayIdx + ((timetableDayOffset % 7) + 7)) % 7;
  const activeDayKey = DAY_KEYS_BY_WEEKDAY[activeWeekdayIdx];
  const activeDate = useMemo(
    () => new Date(now.getFullYear(), now.getMonth(), now.getDate() + timetableDayOffset),
    [now, timetableDayOffset]
  );
  const activeDateIso = `${activeDate.getFullYear()}-${String(activeDate.getMonth() + 1).padStart(2, '0')}-${String(activeDate.getDate()).padStart(2, '0')}`;

  const displayCourses = useMemo(
    () =>
      portal.courses
        .filter((c) => c.day === activeDayKey)
        .sort((a, b) => a.period - b.period),
    [portal.courses, activeDayKey]
  );

  const skippableCourses = useMemo(
    () => displayCourses.filter((c) => c.status !== 'cancelled'),
    [displayCourses]
  );

  const activeDayClassCount = useMemo(() => {
    return Math.max(1, skippableCourses.length || displayCourses.length);
  }, [skippableCourses.length, displayCourses.length]);

  const skippedKeySet = useMemo(
    () => new Set(skippedEntries.map((entry) => entry.key)),
    [skippedEntries]
  );

  const allDaySkipped = useMemo(
    () =>
      skippableCourses.length > 0 &&
      skippableCourses.every((c) => skippedKeySet.has(buildSkippedEntryKey(activeDateIso, c.id))),
    [skippableCourses, skippedKeySet, activeDateIso]
  );

  const activeTuitionCost = useMemo(() => {
    const preset = getFacultyPreset(tuitionSettings?.facultyId || 'liberal');
    return getClassTuitionCost(
      preset.annualTuition,
      tuitionSettings?.dayBasis || 'calendar',
      activeDayClassCount,
      activeDate.getFullYear()
    );
  }, [tuitionSettings, activeDayClassCount, activeDate]);

  const timetableTitle =
    timetableDayOffset === 0
      ? '今日の時間割'
      : timetableDayOffset === 1
        ? `明日の時間割（${weekdaysJa[activeWeekdayIdx]}）`
        : timetableDayOffset === -1
          ? `昨日の時間割（${weekdaysJa[activeWeekdayIdx]}）`
          : `${weekdaysJa[activeWeekdayIdx]}曜日の時間割`;

  const stepTimetableDay = (delta: 1 | -1) => {
    setTimetableSwipeDir(delta);
    setTimetableDayOffset((prev) => prev + delta);
  };

  const nextCourseInfo = useMemo<{ course: CourseItem; badge: string; isToday: boolean } | null>(() => {
    const activeToday = todayCourses.filter((c) => c.status !== 'cancelled');
    for (const c of activeToday) {
      const periodMeta = PERIOD_TIMES[c.period as 1 | 2 | 3 | 4 | 5 | 6];
      const startMin = parseClockMinutes(c.startTime || periodMeta?.start);
      const endMin = parseClockMinutes(c.endTime || periodMeta?.end);
      if (endMin === null || endMin > nowMinutes) {
        const inProgress = startMin !== null && startMin <= nowMinutes;
        return {
          course: c,
          badge: `${inProgress ? '授業中' : '次の授業'} · ${c.period}限`,
          isToday: true,
        };
      }
    }

    for (let offset = 1; offset <= 7; offset++) {
      const targetIdx = (baseWeekdayIdx + offset) % 7;
      const targetDay = DAY_KEYS_BY_WEEKDAY[targetIdx];
      const dayCourses = portal.courses
        .filter((c) => c.day === targetDay && c.status !== 'cancelled')
        .sort((a, b) => a.period - b.period);
      if (dayCourses.length > 0) {
        const dayLabel =
          offset === 1
            ? '明日'
            : offset === 7
              ? `来週${weekdaysJa[targetIdx]}曜`
              : `${weekdaysJa[targetIdx]}曜`;
        return {
          course: dayCourses[0],
          badge: `次の授業 · ${dayLabel} ${dayCourses[0].period}限`,
          isToday: false,
        };
      }
    }

    if (portal.courses[0]) {
      return {
        course: portal.courses[0],
        badge: `次の授業 · ${portal.courses[0].period}限`,
        isToday: false,
      };
    }
    return null;
  }, [todayCourses, nowMinutes, baseWeekdayIdx, portal.courses]);

  const nextCourse = nextCourseInfo?.course ?? null;

  const { isBeforeClassStart, countdown } = useMemo<{
    isBeforeClassStart: boolean;
    countdown: {
      mins: number;
      secs: number;
      progressPct: number;
      isUrgent: boolean;
    } | null;
  }>(() => {
    if (!nextCourseInfo?.isToday) return { isBeforeClassStart: false, countdown: null };
    const c = nextCourseInfo.course;
    const periodMeta = PERIOD_TIMES[c.period as 1 | 2 | 3 | 4 | 5 | 6];
    const startMin = parseClockMinutes(c.startTime || periodMeta?.start);
    if (startMin === null) return { isBeforeClassStart: false, countdown: null };

    const startAt = new Date(now);
    startAt.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
    const diffMs = startAt.getTime() - now.getTime();
    if (diffMs <= 0) return { isBeforeClassStart: false, countdown: null };

    const windowMs = 15 * 60 * 1000;
    if (diffMs > windowMs) {
      return { isBeforeClassStart: true, countdown: null };
    }

    const remainSec = Math.ceil(diffMs / 1000);
    return {
      isBeforeClassStart: true,
      countdown: {
        mins: Math.floor(remainSec / 60),
        secs: remainSec % 60,
        progressPct: Math.min(100, Math.max(0, ((windowMs - diffMs) / windowMs) * 100)),
        isUrgent: remainSec < 180,
      },
    };
  }, [nextCourseInfo, now]);

  const cardTapStorageKey = nextCourse
    ? `vibe-ccs-card-tap-v1:${todayIso}:${nextCourse.id}`
    : '';
  const [cardTappedMap, setCardTappedMap] = useState<Record<string, boolean>>({});
  const isCardTapped = useMemo(() => {
    if (!cardTapStorageKey) return false;
    if (cardTapStorageKey in cardTappedMap) {
      return Boolean(cardTappedMap[cardTapStorageKey]);
    }
    try {
      return localStorage.getItem(cardTapStorageKey) === '1';
    } catch {
      return false;
    }
  }, [cardTapStorageKey, cardTappedMap]);

  const toggleCardTapped = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!cardTapStorageKey) return;
    const nextVal = !isCardTapped;
    setCardTappedMap((prev) => ({ ...prev, [cardTapStorageKey]: nextVal }));
    try {
      if (nextVal) localStorage.setItem(cardTapStorageKey, '1');
      else localStorage.removeItem(cardTapStorageKey);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const intervalMs = countdown ? 1_000 : 30_000;
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [Boolean(countdown)]);

  const surveys = portal.surveys || [];
  const pendingAssignments = portal.assignments.filter((a) => !a.completed);
  const pendingSurveys = surveys.filter((s) => !s.completed);

  const [todoTab, setTodoTab] = useState<'assignments' | 'surveys'>(() =>
    portal.assignments.length > 0 || surveys.length === 0 ? 'assignments' : 'surveys'
  );
  const [showAllTodo, setShowAllTodo] = useState(false);

  const { previewChapels, previewHolidays } = useMemo(() => {
    if (!calendar?.days.length) {
      return { previewChapels: [], previewHolidays: [] };
    }
    const activeDays = calendar.days.filter((d) => !d.isOtherMonth);
    const upcomingDays = activeDays.filter((d) => d.date >= todayIso);
    const baseDays = upcomingDays.length > 0 ? upcomingDays : activeDays;
    return {
      previewChapels: baseDays
        .flatMap((d) =>
          d.events
            .filter((ev) => ev.kind === 'chapel')
            .map((ev) => ({ day: d, event: ev }))
        )
        .slice(0, 3),
      previewHolidays: baseDays
        .filter((d) => Boolean(d.dayLabel) || (!d.isWeekend && (d.isHoliday || d.isBreak || d.isExam)))
        .slice(0, 3),
    };
  }, [calendar, todayIso]);

  const hasCalendarItems = previewChapels.length > 0 || previewHolidays.length > 0;
  const availableFeedTabs = useMemo(() => {
    const list: ('messages' | 'notices' | 'calendar')[] = [];
    if (latestMessages.length > 0) list.push('messages');
    if (portal.notices.length > 0) list.push('notices');
    if (hasCalendarItems) list.push('calendar');
    return list;
  }, [latestMessages.length, portal.notices.length, hasCalendarItems]);

  const [feedTab, setFeedTab] = useState<'messages' | 'notices' | 'calendar'>('messages');
  const activeFeedTab = availableFeedTabs.includes(feedTab) ? feedTab : availableFeedTabs[0] || 'messages';

  const visibleAssignments = showAllTodo ? portal.assignments : portal.assignments.slice(0, 4);
  const visibleSurveys = showAllTodo ? surveys : surveys.slice(0, 4);

  return (
    <motion.div
      variants={stagger}
      initial="hidden"
      animate="visible"
      className="home-grid"
    >
      {/* Calm, Larger Masthead Greeting */}
      <motion.section variants={fadeUp} className="home-full" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 500,
            color: 'var(--ink-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span>{dateTag}</span>
          {portal.profile.year && <span>· {portal.profile.year}</span>}
        </div>
        <h2
          style={{
            margin: 0,
            fontSize: 'clamp(24px, 3.8vw, 31px)',
            fontWeight: 700,
            letterSpacing: '-0.025em',
            lineHeight: 1.25,
          }}
        >
          {greetingText}
        </h2>
      </motion.section>

      {/* Left Column: Next Class Hero, Class Alerts, Today's Timetable */}
      <div className="home-col">
        {nextCourse ? (
          <motion.section
            variants={fadeUp}
            whileTap={{ scale: 0.985 }}
            onClick={() => onSelectCourse(nextCourse)}
            className="hero-card dot-surface-inverted"
            style={{ cursor: 'pointer' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
              <span className="tag tag-inv" style={{ fontSize: 12, padding: '4px 11px', fontWeight: 700 }}>
                {nextCourseInfo?.badge || `次の授業 · ${nextCourse.period}限`}
              </span>
              <span
                className="mono"
                style={{ fontSize: 13, color: 'var(--inverted-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                {nextCourse.startTime}–{nextCourse.endTime}
                <ArrowUpRight size={15} />
              </span>
            </div>

            <h3
              style={{
                margin: 0,
                fontSize: 'clamp(22px, 3.2vw, 27px)',
                fontWeight: 700,
                letterSpacing: '-0.025em',
                lineHeight: 1.28,
              }}
            >
              {nextCourse.title}
            </h3>

            {nextCourse.statusNote && (() => {
              const kind =
                nextCourse.status === 'cancelled' || /休講/.test(nextCourse.statusNote)
                  ? 'cancel'
                  : /補講/.test(nextCourse.statusNote)
                    ? 'makeup'
                    : 'room';
              const label = kind === 'cancel' ? '休講' : kind === 'makeup' ? '補講' : '教室変更';
              const isGeneric = /^(補講|休講)情報あり$/.test(nextCourse.statusNote);
              return (
                <div className={`status-banner is-${kind}`} style={{ marginTop: 14 }}>
                  <span className={`status-pill is-${kind}`}>{label}</span>
                  <span className="status-banner-when">
                    {isGeneric ? '日程は授業ページで確認' : nextCourse.statusNote}
                  </span>
                </div>
              );
            })()}

            {countdown && (
              <div style={{ marginTop: 18 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginBottom: 8,
                  }}
                >
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: countdown.isUrgent ? '#ef4444' : 'var(--inverted-muted)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <Clock size={12} />
                    授業開始まで
                  </span>
                  <span
                    className="mono"
                    style={{
                      fontSize: 16,
                      fontWeight: 700,
                      letterSpacing: '-0.02em',
                      fontVariantNumeric: 'tabular-nums',
                      color: countdown.isUrgent ? '#ef4444' : 'var(--inverted-ink)',
                    }}
                  >
                    あと {countdown.mins}分{String(countdown.secs).padStart(2, '0')}秒
                  </span>
                </div>
                <div
                  style={{
                    height: 6,
                    borderRadius: 999,
                    background: countdown.isUrgent
                      ? 'rgba(239, 68, 68, 0.24)'
                      : 'color-mix(in srgb, var(--inverted-ink) 18%, transparent)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${countdown.progressPct.toFixed(1)}%`,
                      borderRadius: 999,
                      background: countdown.isUrgent ? '#ef4444' : 'var(--inverted-ink)',
                      transition: 'width 0.45s linear, background-color 0.25s ease',
                    }}
                  />
                </div>
              </div>
            )}

            {isBeforeClassStart && (
              <div style={{ marginTop: 16 }}>
                <button
                  type="button"
                  onClick={toggleCardTapped}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 12,
                    border: isCardTapped
                      ? '1px solid transparent'
                      : '1px solid var(--inverted-border)',
                    background: isCardTapped
                      ? 'var(--inverted-ink)'
                      : 'color-mix(in srgb, var(--inverted-ink) 10%, transparent)',
                    color: isCardTapped ? 'var(--inverted-bg)' : 'var(--inverted-ink)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.16s ease',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <CreditCard size={15} />
                    <span>{isCardTapped ? 'カードリーダー ピッ済み' : 'カードリーダー ピッした？'}</span>
                  </span>
                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      border: isCardTapped
                        ? '1.5px solid var(--inverted-bg)'
                        : '1.5px solid var(--inverted-muted)',
                      background: isCardTapped ? 'var(--inverted-bg)' : 'transparent',
                      color: isCardTapped ? 'var(--inverted-ink)' : 'transparent',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {isCardTapped && <Check size={12} strokeWidth={2.8} />}
                  </span>
                </button>
              </div>
            )}

            <div
              style={{
                marginTop: 22,
                paddingTop: 16,
                borderTop: '1px solid var(--inverted-border)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                fontSize: 13.5,
                color: 'var(--inverted-muted)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--inverted-ink)', fontWeight: 600 }}>
                <MapPin size={14} />
                {nextCourse.campus ? `${nextCourse.campus} · ` : ''}{nextCourse.room}
              </span>
              {nextCourse.instructor && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <User size={14} />
                  {nextCourse.instructor}
                </span>
              )}
            </div>
          </motion.section>
        ) : (
          <motion.section
            variants={fadeUp}
            whileTap={{ scale: 0.985 }}
            onClick={() => onJumpTab('portal')}
            className="hero-card dot-surface-inverted"
            style={{ cursor: 'pointer' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <span className="tag tag-inv" style={{ fontSize: 12, padding: '4px 11px' }}>
                CCS 接続済み
              </span>
              <ArrowUpRight size={17} />
            </div>
            <h3 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
              {portal.pageTitle || 'CCS ポータルに接続済み'}
            </h3>
            <p style={{ margin: '10px 0 0', fontSize: 13.5, color: 'var(--inverted-muted)', lineHeight: 1.6 }}>
              メニュー {portal.menuLinks.length} 件・お知らせ {portal.notices.length} 件を閲覧できます。
            </p>
          </motion.section>
        )}

        {/* Class Alerts (休講・教室変更・補講) */}
        {portal.alerts.length > 0 && (
          <motion.section variants={fadeUp}>
            <div className="home-section-head">
              <span className="home-section-title">授業変更</span>
              <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {portal.alerts.length}件
              </span>
            </div>

            <div className="home-group-card">
              {portal.alerts.map((alert, idx) => {
                const idMatch = alert.url?.match(/[?&]jugyou_id=([^&#]+)/i);
                const jugyouId = idMatch ? decodeURIComponent(idMatch[1]) : '';
                const matchedCourse =
                  (jugyouId && portal.courses.find((c) => c.url?.includes(`jugyou_id=${jugyouId}`))) ||
                  (alert.url ? portal.courses.find((c) => c.url === alert.url) : undefined) ||
                  null;

                return (
                  <div key={alert.id}>
                    <button
                      type="button"
                      className="home-row"
                      onClick={() => {
                        if (matchedCourse) {
                          onSelectCourse(matchedCourse);
                        } else if (alert.url || alert.postback) {
                          onOpenLiveLink(alert.url, alert.postback);
                        } else {
                          onJumpTab('notices');
                        }
                      }}
                    >
                      <span
                        className={`status-pill is-${alert.type === 'cancel' ? 'cancel' : alert.type === 'makeup' ? 'makeup' : 'room'}`}
                        style={{ fontSize: 11, padding: '4px 10px' }}
                      >
                        {alertLabel(alert.type)}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {matchedCourse?.title || alert.course}
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 3 }}>
                          {matchedCourse
                            ? `${alert.date ? `${alert.date} ` : ''}${alertLabel(alert.type)}${matchedCourse.room ? ` · ${matchedCourse.room}` : ''}`
                            : alert.detail}
                        </div>
                      </div>
                      <ChevronRight size={17} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                    </button>
                    {idx < portal.alerts.length - 1 && (
                      <div className="hairline" style={{ margin: '0 18px', width: 'auto' }} />
                    )}
                  </div>
                );
              })}
            </div>
          </motion.section>
        )}

        {/* Today's / Swipable Day Timetable in a Single Clean Grouped Card */}
        {portal.courses.length > 0 && (
          <motion.section variants={fadeUp}>
            <div className="home-section-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span className="home-section-title">{timetableTitle}</span>
                {timetableDayOffset !== 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTimetableSwipeDir(timetableDayOffset > 0 ? -1 : 1);
                      setTimetableDayOffset(0);
                    }}
                    className="tag"
                    style={{
                      fontSize: 11,
                      padding: '2px 8px',
                      cursor: 'pointer',
                    }}
                  >
                    今日へ
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => stepTimetableDay(-1)}
                  className="icon-btn"
                  aria-label="前の日の時間割"
                  style={{ width: 28, height: 28 }}
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => stepTimetableDay(1)}
                  className="icon-btn"
                  aria-label="次の日の時間割"
                  style={{ width: 28, height: 28 }}
                >
                  <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  className="section-link"
                  style={{ fontSize: 13, marginLeft: 4 }}
                  onClick={() => onJumpTab('timetable')}
                >
                  すべて見る <ChevronRight size={15} />
                </button>
              </div>
            </div>

            <div
              className="home-group-card"
              style={{ overflow: 'hidden', touchAction: 'pan-y', userSelect: 'none', cursor: 'grab' }}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                swipeTouchRef.current = {
                  pointerId: e.pointerId,
                  x: e.clientX,
                  y: e.clientY,
                  locked: null,
                };
                suppressSwipeClickRef.current = false;
              }}
              onPointerMove={(e) => {
                const st = swipeTouchRef.current;
                if (!st || st.pointerId !== e.pointerId) return;
                const dx = e.clientX - st.x;
                const dy = e.clientY - st.y;
                if (st.locked === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
                  st.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
                  if (st.locked === 'x') {
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // Ignore capture errors
                    }
                  }
                }
                if (st.locked === 'x') {
                  if (Math.abs(dx) >= 12) {
                    suppressSwipeClickRef.current = true;
                  }
                  swipeDragX.set(dx * 0.45);
                }
              }}
              onPointerUp={(e) => {
                const st = swipeTouchRef.current;
                if (!st || st.pointerId !== e.pointerId) return;
                swipeTouchRef.current = null;
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // Ignore release errors
                }
                const dx = e.clientX - st.x;
                if (st.locked === 'x' && Math.abs(dx) >= 40) {
                  swipeDragX.set(0);
                  stepTimetableDay(dx < 0 ? 1 : -1);
                } else {
                  animate(swipeDragX, 0, { duration: 0.14 });
                }
                if (suppressSwipeClickRef.current) {
                  window.setTimeout(() => {
                    suppressSwipeClickRef.current = false;
                  }, 50);
                }
              }}
              onPointerCancel={(e) => {
                const st = swipeTouchRef.current;
                if (!st || st.pointerId !== e.pointerId) return;
                swipeTouchRef.current = null;
                suppressSwipeClickRef.current = false;
                animate(swipeDragX, 0, { duration: 0.14 });
              }}
              onClickCapture={(e) => {
                if (suppressSwipeClickRef.current) {
                  e.preventDefault();
                  e.stopPropagation();
                  suppressSwipeClickRef.current = false;
                }
              }}
            >
              <motion.div style={{ x: swipeDragX, touchAction: 'pan-y' }}>
                <motion.div
                  key={`${activeDayKey}:${timetableDayOffset}`}
                  initial={{ x: timetableSwipeDir * 28 }}
                  animate={{ x: 0 }}
                  transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                >
                  {displayCourses.length === 0 ? (
                    <div
                      style={{
                        padding: '22px 18px',
                        textAlign: 'center',
                        fontSize: 13,
                        color: 'var(--ink-muted)',
                      }}
                    >
                      {weekdaysJa[activeWeekdayIdx]}曜日の授業はありません
                    </div>
                  ) : (
                    displayCourses.map((course, idx) => {
                      const isCancelled = course.status === 'cancelled';
                      const skipKey = buildSkippedEntryKey(activeDateIso, course.id);
                      const isSkipped = skippedKeySet.has(skipKey);
                      return (
                        <div key={course.id}>
                          <div
                            role="button"
                            tabIndex={0}
                            className="home-row"
                            onClick={() => onSelectCourse(course)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onSelectCourse(course);
                              }
                            }}
                            style={{ opacity: isCancelled ? 0.56 : 1 }}
                          >
                            <div
                              style={{
                                width: 52,
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                borderRight: '1px solid var(--border)',
                                paddingRight: 14,
                                flexShrink: 0,
                              }}
                            >
                              <span className="mono" style={{ fontSize: 20, fontWeight: 800, lineHeight: 1 }}>
                                {course.period}
                              </span>
                              <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 5 }}>
                                {course.startTime}
                              </span>
                            </div>

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span
                                  style={{
                                    fontSize: 15.5,
                                    fontWeight: 700,
                                    textDecoration: isCancelled || isSkipped ? 'line-through' : 'none',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {course.title}
                                </span>
                                {course.status === 'room_changed' && (
                                  <span className="status-pill is-room" style={{ fontSize: 10, padding: '2px 8px' }}>
                                    教室変更
                                  </span>
                                )}
                                {isCancelled && (
                                  <span className="status-pill is-cancel" style={{ fontSize: 10, padding: '2px 8px' }}>
                                    休講
                                  </span>
                                )}
                                {!isCancelled && /補講/.test(course.statusNote || '') && (
                                  <span className="status-pill is-makeup" style={{ fontSize: 10, padding: '2px 8px' }}>
                                    補講
                                  </span>
                                )}
                              </div>
                              <div
                                style={{
                                  marginTop: 5,
                                  fontSize: 13,
                                  color: 'var(--ink-secondary)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                  gap: '4px 10px',
                                }}
                              >
                                <span
                                  style={{
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    maxWidth: '100%',
                                  }}
                                >
                                  {course.room}
                                  {course.instructor ? ` · ${course.instructor}` : ''}
                                </span>

                                {!isCancelled && onToggleSkippedCourse && (
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={isSkipped}
                                    data-no-ptr
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onToggleSkippedCourse(course, activeDateIso, activeDayClassCount);
                                    }}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 8,
                                      minHeight: 38,
                                      padding: '7px 13px',
                                      borderRadius: 12,
                                      border: isSkipped
                                        ? '1px solid rgba(239, 68, 68, 0.5)'
                                        : '1px solid var(--border-strong)',
                                      background: isSkipped
                                        ? 'rgba(239, 68, 68, 0.12)'
                                        : 'var(--bg-subtle)',
                                      color: isSkipped ? '#ef4444' : 'var(--ink-secondary)',
                                      fontSize: 12.5,
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                      userSelect: 'none',
                                      touchAction: 'manipulation',
                                      whiteSpace: 'nowrap',
                                      flexShrink: 0,
                                    }}
                                  >
                                    <span
                                      aria-hidden="true"
                                      style={{
                                        width: 18,
                                        height: 18,
                                        borderRadius: 5,
                                        border: isSkipped
                                          ? '1.5px solid #ef4444'
                                          : '1.5px solid var(--ink-muted)',
                                        background: isSkipped ? '#ef4444' : 'transparent',
                                        color: '#ffffff',
                                        display: 'grid',
                                        placeItems: 'center',
                                        flexShrink: 0,
                                      }}
                                    >
                                      {isSkipped && <Check size={12} strokeWidth={3} />}
                                    </span>
                                    <span>飛んじゃった...?</span>
                                    {isSkipped && (
                                      <span className="mono" style={{ fontWeight: 700 }}>
                                        {formatNegativeYen(activeTuitionCost)}
                                      </span>
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>

                            <ChevronRight size={17} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                          </div>
                          {idx < displayCourses.length - 1 && (
                            <div className="hairline" style={{ margin: '0 18px', width: 'auto' }} />
                          )}
                        </div>
                      );
                    })
                  )}
                </motion.div>
              </motion.div>
            </div>

            {skippableCourses.length > 0 && onSetSkippedCoursesForDate && (
              <button
                type="button"
                role="checkbox"
                aria-checked={allDaySkipped}
                data-no-ptr
                onClick={() =>
                  onSetSkippedCoursesForDate(skippableCourses, activeDateIso, !allDaySkipped)
                }
                style={{
                  marginTop: 10,
                  width: '100%',
                  minHeight: 56,
                  padding: '12px 16px',
                  borderRadius: 18,
                  border: allDaySkipped
                    ? '1px solid rgba(239, 68, 68, 0.5)'
                    : '1px solid var(--border-strong)',
                  background: allDaySkipped
                    ? 'rgba(239, 68, 68, 0.1)'
                    : 'var(--surface)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  textAlign: 'left',
                  cursor: 'pointer',
                  userSelect: 'none',
                  touchAction: 'manipulation',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 7,
                      border: allDaySkipped
                        ? '1.5px solid #ef4444'
                        : '1.5px solid var(--ink-muted)',
                      background: allDaySkipped ? '#ef4444' : 'transparent',
                      color: '#ffffff',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {allDaySkipped && <Check size={14} strokeWidth={3} />}
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                    <span
                      style={{
                        fontSize: 14,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        color: allDaySkipped ? '#ef4444' : 'var(--ink)',
                      }}
                    >
                      セルフ全休
                    </span>
                    <span style={{ fontSize: 11.5, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                      この日の全{skippableCourses.length}コマを飛ぶ
                    </span>
                  </span>
                </span>

                <span
                  className="mono"
                  style={{
                    fontSize: 14,
                    fontWeight: 800,
                    color: allDaySkipped ? '#ef4444' : 'var(--ink-muted)',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {formatNegativeYen(activeTuitionCost * skippableCourses.length)}
                </span>
              </button>
            )}
          </motion.section>
        )}
      </div>

      {/* Right Column: Segmented Tasks/Surveys & Latest Info */}
      <div className="home-col">
        {/* Card 1: 課題・アンケート (strictly separated via segmented switcher) */}
        {(portal.assignments.length > 0 || surveys.length > 0) && (
          <motion.section variants={fadeUp}>
            <div className="home-section-head">
              <span className="home-section-title">やること</span>
              <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                残り {todoTab === 'assignments' ? pendingAssignments.length : pendingSurveys.length}件
              </span>
            </div>

            <div className="home-group-card">
              {portal.assignments.length > 0 && surveys.length > 0 && (
                <div style={{ padding: '12px 14px 6px' }}>
                  <div className="segmented" style={{ width: '100%' }}>
                    {(
                      [
                        { id: 'assignments', label: '課題', count: pendingAssignments.length },
                        { id: 'surveys', label: 'アンケート', count: pendingSurveys.length },
                      ] as const
                    ).map((t) => {
                      const active = todoTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setTodoTab(t.id);
                            setShowAllTodo(false);
                          }}
                          className={`segmented-btn ${active ? 'active' : ''}`}
                          style={{ flex: 1, fontSize: 13, padding: '7px 10px' }}
                        >
                          {active && (
                            <motion.span
                              layoutId="home-todo-pill"
                              className="segmented-indicator"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            />
                          )}
                          <span>
                            {t.label} ({t.count})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <AnimatePresence mode="wait">
                {todoTab === 'assignments' && portal.assignments.length > 0 ? (
                  <motion.div
                    key="todo-assignments"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                  >
                    {visibleAssignments.map((item: AssignmentItem, idx) => (
                      <div key={item.id}>
                        <div className="home-row" style={{ padding: '14px 16px', cursor: 'default' }}>
                          <button
                            type="button"
                            aria-label={item.completed ? '未完了に戻す' : '完了にする'}
                            onClick={() => onToggleAssignment(item.id)}
                            style={{ padding: 4, display: 'grid', placeItems: 'center', flexShrink: 0 }}
                          >
                            <motion.div
                              animate={{
                                backgroundColor: item.completed ? 'var(--inverted-bg)' : 'transparent',
                                borderColor: item.completed ? 'var(--inverted-bg)' : 'var(--border-strong)',
                              }}
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: 8,
                                border: '1.5px solid var(--border-strong)',
                                display: 'grid',
                                placeItems: 'center',
                                color: 'var(--inverted-ink)',
                              }}
                            >
                              {item.completed && <Check size={14} strokeWidth={2.8} />}
                            </motion.div>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (item.url && isDirectCcsSubmissionUrl(item.url, `${item.title} ${item.courseTitle}`)) {
                                window.open(item.url, '_blank', 'noopener,noreferrer');
                              } else if (item.url || item.postback) {
                                onOpenLiveLink(item.url, item.postback);
                              } else {
                                onToggleAssignment(item.id);
                              }
                            }}
                            style={{
                              flex: 1,
                              minWidth: 0,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 10,
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ flex: 1, minWidth: 0, opacity: item.completed ? 0.45 : 1 }}>
                              <div
                                style={{
                                  fontSize: 15,
                                  fontWeight: 600,
                                  textDecoration: item.completed ? 'line-through' : 'none',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {item.title}
                              </div>
                              <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 3 }}>
                                {item.courseTitle}
                              </div>
                            </div>

                            <span
                              className={`mono tag ${item.urgent && !item.completed ? 'tag-solid' : ''}`}
                              style={{ fontSize: 11, padding: '4px 9px', flexShrink: 0 }}
                            >
                              <Clock size={11} />
                              {item.completed ? '完了' : item.dueLabel}
                            </span>

                            {(item.url || item.postback) && (
                              <ExternalLink size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                            )}
                          </button>
                        </div>
                        {idx < visibleAssignments.length - 1 && (
                          <div className="hairline" style={{ margin: '0 16px', width: 'auto' }} />
                        )}
                      </div>
                    ))}
                    {portal.assignments.length > 4 && (
                      <>
                        <div className="hairline" />
                        <button
                          type="button"
                          onClick={() => setShowAllTodo((v) => !v)}
                          style={{
                            width: '100%',
                            padding: '12px 16px',
                            fontSize: 13,
                            fontWeight: 600,
                            color: 'var(--ink-secondary)',
                            textAlign: 'center',
                          }}
                        >
                          {showAllTodo ? '折りたたむ' : `すべて表示（全${portal.assignments.length}件）`}
                        </button>
                      </>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="todo-surveys"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                  >
                    {visibleSurveys.map((item: SurveyItem, idx) => {
                      const rowInner = (
                        <>
                          <div style={{ flex: 1, minWidth: 0, opacity: item.completed ? 0.45 : 1 }}>
                            <div
                              style={{
                                fontSize: 15,
                                fontWeight: 600,
                                textDecoration: item.completed ? 'line-through' : 'none',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {item.title}
                            </div>
                            {item.courseTitle && (
                              <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 3 }}>
                                {item.courseTitle}
                              </div>
                            )}
                          </div>
                          <span
                            className={`mono tag ${item.urgent && !item.completed ? 'tag-solid' : ''}`}
                            style={{ fontSize: 11, padding: '4px 9px', flexShrink: 0 }}
                          >
                            <Clock size={11} />
                            {item.completed ? '回答済' : item.dueLabel}
                          </span>
                          {(item.url || item.postback) && (
                            <ExternalLink size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                          )}
                        </>
                      );

                      return (
                        <div key={item.id}>
                          {item.url ? (
                            <a href={item.url} target="_blank" rel="noreferrer" className="home-row" style={{ padding: '15px 18px' }}>
                              {rowInner}
                            </a>
                          ) : (
                            <button
                              type="button"
                              className="home-row"
                              style={{ padding: '15px 18px' }}
                              onClick={() => {
                                if (item.postback) {
                                  onOpenLiveLink(null, item.postback);
                                } else {
                                  onToggleSurvey(item.id);
                                }
                              }}
                            >
                              {rowInner}
                            </button>
                          )}
                          {idx < visibleSurveys.length - 1 && (
                            <div className="hairline" style={{ margin: '0 16px', width: 'auto' }} />
                          )}
                        </div>
                      );
                    })}
                    {surveys.length > 4 && (
                      <>
                        <div className="hairline" />
                        <button
                          type="button"
                          onClick={() => setShowAllTodo((v) => !v)}
                          style={{
                            width: '100%',
                            padding: '12px 16px',
                            fontSize: 13,
                            fontWeight: 600,
                            color: 'var(--ink-secondary)',
                            textAlign: 'center',
                          }}
                        >
                          {showAllTodo ? '折りたたむ' : `すべて表示（全${surveys.length}件）`}
                        </button>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>
        )}

        {/* Card 2: 新着・予定 (Messages / Notices / Chapel & Holidays) */}
        {availableFeedTabs.length > 0 && (
          <motion.section variants={fadeUp}>
            <div className="home-section-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="home-section-title">新着・予定</span>
                {activeFeedTab === 'messages' && recentMessageCount > 0 && (
                  <span className="tag tag-solid mono" style={{ fontSize: 11, padding: '2px 8px' }}>
                    新着 {recentMessageCount}件
                  </span>
                )}
              </div>
              <button
                type="button"
                className="section-link"
                style={{ fontSize: 13 }}
                onClick={() => {
                  if (activeFeedTab === 'calendar') {
                    onOpenCalendar?.();
                  } else {
                    onJumpTab(activeFeedTab);
                  }
                }}
              >
                すべて見る <ChevronRight size={15} />
              </button>
            </div>

            <div className="home-group-card">
              {availableFeedTabs.length > 1 && (
                <div style={{ padding: '12px 14px 6px' }}>
                  <div className="segmented" style={{ width: '100%' }}>
                    {availableFeedTabs.map((tabKey) => {
                      const active = activeFeedTab === tabKey;
                      const label =
                        tabKey === 'messages'
                          ? 'メッセージ'
                          : tabKey === 'notices'
                            ? 'お知らせ'
                            : 'チャペル・休日';
                      return (
                        <button
                          key={tabKey}
                          type="button"
                          onClick={() => setFeedTab(tabKey)}
                          className={`segmented-btn ${active ? 'active' : ''}`}
                          style={{ flex: 1, fontSize: 12.5, padding: '7px 8px' }}
                        >
                          {active && (
                            <motion.span
                              layoutId="home-feed-pill"
                              className="segmented-indicator"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            />
                          )}
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <AnimatePresence mode="wait">
                {activeFeedTab === 'messages' && (
                  <motion.div
                    key="feed-messages"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                  >
                    {latestMessages.slice(0, 3).map((msg, idx) => {
                      const isUrgentMsg = /至急/.test(msg.statusText || '');
                      return (
                      <div key={msg.id}>
                        <button
                          type="button"
                          className="home-row"
                          style={isUrgentMsg ? { borderLeft: '3px solid #dc2626', background: 'rgba(220, 38, 38, 0.05)' } : undefined}
                          onClick={() => (onSelectMessage ? onSelectMessage(msg) : onJumpTab('messages'))}
                        >
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                              {isRecentNotificationDate(msg.date, 3) && (
                                <span
                                  style={{
                                    width: 7,
                                    height: 7,
                                    borderRadius: '50%',
                                    background: isUrgentMsg ? '#dc2626' : 'var(--ink)',
                                    flexShrink: 0,
                                  }}
                                />
                              )}
                              {isUrgentMsg && (
                                <span
                                  className="status-pill is-cancel"
                                  style={{
                                    fontSize: 10,
                                    padding: '1px 6px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 3,
                                    flexShrink: 0,
                                  }}
                                >
                                  <AlertTriangle size={9} />
                                  至急
                                </span>
                              )}
                              <span style={{ fontSize: 12, color: 'var(--ink-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {msg.courseName || msg.sender}
                              </span>
                              <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 'auto', flexShrink: 0 }}>
                                {msg.date}
                              </span>
                            </div>
                            <div
                              style={{
                                marginTop: 5,
                                fontSize: 15,
                                fontWeight: msg.unread ? 700 : 600,
                                lineHeight: 1.4,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {msg.subject}
                            </div>
                          </div>
                          <Mail size={16} color={isUrgentMsg ? '#dc2626' : 'var(--ink-muted)'} style={{ flexShrink: 0 }} />
                        </button>
                        {idx < Math.min(3, latestMessages.length) - 1 && (
                          <div className="hairline" style={{ margin: '0 18px', width: 'auto' }} />
                        )}
                      </div>
                      );
                    })}
                  </motion.div>
                )}

                {activeFeedTab === 'notices' && (
                  <motion.div
                    key="feed-notices"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                  >
                    {portal.notices.slice(0, 3).map((notice, idx) => (
                      <div key={notice.id}>
                        <button
                          type="button"
                          className="home-row"
                          onClick={() => onSelectNotice(notice)}
                        >
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                              {notice.unread && (
                                <span
                                  style={{
                                    width: 7,
                                    height: 7,
                                    borderRadius: '50%',
                                    background: 'var(--ink)',
                                    flexShrink: 0,
                                  }}
                                />
                              )}
                              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{notice.sender}</span>
                              <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 'auto' }}>
                                {notice.date}
                              </span>
                            </div>
                            <div
                              style={{
                                marginTop: 5,
                                fontSize: 15,
                                fontWeight: 600,
                                lineHeight: 1.45,
                              }}
                            >
                              {notice.title}
                            </div>
                          </div>
                          <FileText size={16} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                        </button>
                        {idx < Math.min(3, portal.notices.length) - 1 && (
                          <div className="hairline" style={{ margin: '0 18px', width: 'auto' }} />
                        )}
                      </div>
                    ))}
                  </motion.div>
                )}

                {activeFeedTab === 'calendar' && (
                  <motion.div
                    key="feed-calendar"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                  >
                    {previewChapels.map(({ day, event }, idx) => (
                      <div key={event.id}>
                        <button type="button" className="home-row" onClick={onOpenCalendar}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span className="tag tag-solid" style={{ fontSize: 11, padding: '2px 8px' }}>
                                {fmtShortDate(day.date)}
                              </span>
                              {event.campus ? (
                                <span className="tag" style={{ fontSize: 11, padding: '2px 8px' }}>
                                  {event.campus}
                                </span>
                              ) : null}
                            </div>
                            <div style={{ marginTop: 5, fontSize: 15, fontWeight: 600, lineHeight: 1.45 }}>
                              {event.title}
                            </div>
                          </div>
                          <Calendar size={16} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                        </button>
                        {(idx < previewChapels.length - 1 || previewHolidays.length > 0) && (
                          <div className="hairline" style={{ margin: '0 18px', width: 'auto' }} />
                        )}
                      </div>
                    ))}
                    {previewHolidays.map((day, idx) => {
                      const badge = day.isExam ? '試験' : day.isBreak ? '休暇' : day.isHoliday ? '休日' : '行事';
                      return (
                        <div key={day.date}>
                          <button type="button" className="home-row" onClick={onOpenCalendar}>
                            <span className="tag" style={{ fontSize: 11, padding: '3px 9px', flexShrink: 0 }}>
                              {fmtShortDate(day.date)}
                            </span>
                            <span
                              style={{
                                flex: 1,
                                fontSize: 15,
                                fontWeight: 600,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {day.dayLabel || badge}
                            </span>
                            <span className="tag" style={{ fontSize: 11, padding: '3px 9px', flexShrink: 0 }}>
                              {badge}
                            </span>
                          </button>
                          {idx < previewHolidays.length - 1 && (
                            <div className="hairline" style={{ margin: '0 18px', width: 'auto' }} />
                          )}
                        </div>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>
        )}
      </div>
    </motion.div>
  );
}
