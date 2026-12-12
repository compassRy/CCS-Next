import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Calendar, ChevronRight, Copy, Grid3X3, List, MapPin, User, ExternalLink } from 'lucide-react';
import { DAY_META, PERIOD_TIMES } from '../data/scheduleMeta';
import { CalendarView } from './CalendarView';
import type {
  CalendarEventItem,
  CalendarMonthData,
  CourseItem,
  DayKey,
  MenuLinkItem,
  PortalPayload,
} from '../types';

interface TimetableViewProps {
  portal: PortalPayload;
  initialDay: DayKey;
  onSelectCourse: (course: CourseItem) => void;
  onOpenLiveLink: (url?: string | null, postback?: { eventTarget: string; eventArgument: string } | null) => void;
  onCopyDiagnostics?: () => void;
  calendar?: CalendarMonthData | null;
  calendarLoading?: boolean;
  calendarError?: string | null;
  calendarYm?: string;
  onChangeCalendarMonth?: (ym?: string) => void;
  onOpenCalendarEvent?: (event: CalendarEventItem) => void;
  modeOverride?: 'day' | 'week' | 'calendar' | null;
  onModeChange?: (mode: 'day' | 'week' | 'calendar') => void;
}

export function TimetableView({
  portal,
  initialDay,
  onSelectCourse,
  onOpenLiveLink,
  onCopyDiagnostics,
  calendar = null,
  calendarLoading = false,
  calendarError = null,
  calendarYm = '',
  onChangeCalendarMonth,
  onOpenCalendarEvent,
  modeOverride = null,
  onModeChange,
}: TimetableViewProps) {
  const days = DAY_META;
  const periods: (1 | 2 | 3 | 4 | 5 | 6)[] = [1, 2, 3, 4, 5, 6];

  const [viewMode, setViewMode] = useState<'day' | 'week' | 'calendar'>(() =>
    modeOverride || (typeof window !== 'undefined' && window.innerWidth >= 768 ? 'week' : 'day')
  );
  useEffect(() => {
    if (modeOverride) {
      setViewMode(modeOverride);
    }
  }, [modeOverride]);
  const [selectedDay, setSelectedDay] = useState<DayKey>(initialDay);

  const dayCourses = portal.courses
    .filter((c) => c.day === selectedDay)
    .sort((a, b) => a.period - b.period);

  const liveTimetableLinks: MenuLinkItem[] = portal.menuLinks.filter((m) =>
    /時間割|履修|授業|シラバス/.test(m.label)
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
    >
      {/* Header + Segmented View Switch */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          {portal.profile.year && (
            <div className="mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: 'var(--ink-muted)' }}>
              {portal.profile.year}
            </div>
          )}
          <h2 style={{ margin: '2px 0 0', fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
            時間割
          </h2>
        </div>

        <div className="segmented">
          {(
            [
              { id: 'day', label: '日別', icon: List },
              { id: 'week', label: '週間', icon: Grid3X3 },
              { id: 'calendar', label: 'カレンダー', icon: Calendar },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setViewMode(tab.id);
                  onModeChange?.(tab.id);
                }}
                className={`segmented-btn ${active ? 'active' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                {active && (
                  <motion.span
                    layoutId="timetable-view-pill"
                    className="segmented-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <Icon size={13} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Calendar View or Live Mode helper / Timetable */}
      {viewMode === 'calendar' ? (
        <CalendarView
          calendar={calendar}
          loading={calendarLoading}
          error={calendarError}
          activeYm={calendarYm}
          onChangeMonth={(ym) => onChangeCalendarMonth?.(ym)}
          onOpenEvent={(ev) => onOpenCalendarEvent?.(ev)}
        />
      ) : portal.courses.length === 0 ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Calendar size={17} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>CCS 時間割ページを開く</span>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
            ログイン後のポータルから検出された授業・時間割メニューを開けます。
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {liveTimetableLinks.length > 0 ? (
              liveTimetableLinks.map((link) => (
                <motion.button
                  key={link.id}
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={() => onOpenLiveLink(link.url, link.postback)}
                  className="btn-secondary"
                  style={{ justifyContent: 'space-between', padding: '0 16px' }}
                >
                  <span>{link.label}</span>
                  <ExternalLink size={14} />
                </motion.button>
              ))
            ) : (
              <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                「メニュー」タブからすべてのCCSページへアクセスできます。
              </div>
            )}
            {onCopyDiagnostics && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={onCopyDiagnostics}
                className="btn-secondary"
                style={{ justifyContent: 'space-between', padding: '0 16px', marginTop: 4 }}
              >
                <span>時間割が出ないとき：構造診断データをコピー</span>
                <Copy size={14} />
              </motion.button>
            )}
          </div>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {viewMode === 'day' ? (
            <motion.div
              key="day-view"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 0.2 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
            >
              {/* Day Selector Strip */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(7, 1fr)',
                  gap: 3,
                  padding: 4,
                  borderRadius: 18,
                  background: 'var(--bg-muted)',
                  border: '1px solid var(--border)',
                }}
              >
                {days.map((day) => {
                  const active = selectedDay === day.key;
                  const count = portal.courses.filter((c) => c.day === day.key).length;
                  return (
                    <button
                      key={day.key}
                      type="button"
                      onClick={() => setSelectedDay(day.key)}
                      style={{
                        position: 'relative',
                        padding: '8px 2px',
                        borderRadius: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 3,
                        color: active ? 'var(--inverted-ink)' : 'var(--ink-secondary)',
                        zIndex: 1,
                        transition: 'color 0.2s ease',
                      }}
                    >
                      {active && (
                        <motion.span
                          layoutId="active-day-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            borderRadius: 14,
                            background: 'var(--inverted-bg)',
                            zIndex: -1,
                          }}
                        />
                      )}
                      <span className="mono" style={{ fontSize: 8.5, opacity: 0.72, letterSpacing: '0.06em' }}>
                        {day.en}
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>{day.short}</span>
                      <span
                        style={{
                          width: 4,
                          height: 4,
                          borderRadius: '50%',
                          background: count > 0 ? 'currentColor' : 'transparent',
                          opacity: active ? 0.9 : 0.35,
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Period List for Selected Day */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={selectedDay}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="card-grid-2"
                >
                  {periods.map((period) => {
                    const course = dayCourses.find((c) => c.period === period);
                    const time = PERIOD_TIMES[period];

                    if (!course) {
                      return (
                        <div
                          key={period}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 14,
                            padding: '10px 14px',
                            borderRadius: 16,
                            border: '1px dashed var(--border)',
                            opacity: 0.55,
                          }}
                        >
                          <div className="mono" style={{ width: 42, fontSize: 11, color: 'var(--ink-muted)' }}>
                            {period}限
                          </div>
                          <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                            {time.start}–{time.end}
                          </div>
                          <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--ink-muted)' }}>
                            空きコマ
                          </div>
                        </div>
                      );
                    }

                    const isCancelled = course.status === 'cancelled';

                    return (
                      <motion.button
                        key={course.id}
                        type="button"
                        whileTap={{ scale: 0.985 }}
                        onClick={() => onSelectCourse(course)}
                        className="card card-interactive"
                        style={{
                          textAlign: 'left',
                          width: '100%',
                          padding: 16,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 12,
                          borderStyle: isCancelled ? 'dashed' : 'solid',
                          opacity: isCancelled ? 0.62 : 1,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="tag tag-solid mono" style={{ fontSize: 10 }}>
                              {period}限
                            </span>
                            <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                              {course.startTime}–{course.endTime}
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {course.status === 'room_changed' && (
                              <span className="status-pill is-room" style={{ fontSize: 10, padding: '2px 8px' }}>教室変更</span>
                            )}
                            {isCancelled && (
                              <span className="status-pill is-cancel" style={{ fontSize: 10, padding: '2px 8px' }}>休講</span>
                            )}
                            {!isCancelled && /補講/.test(course.statusNote || '') && (
                              <span className="status-pill is-makeup" style={{ fontSize: 10, padding: '2px 8px' }}>補講</span>
                            )}
                            <ChevronRight size={15} color="var(--ink-muted)" />
                          </div>
                        </div>

                        {course.statusNote && !/^(補講|休講)情報あり$/.test(course.statusNote) && (
                          <div
                            className={`status-banner is-${
                              isCancelled || /休講/.test(course.statusNote)
                                ? 'cancel'
                                : /補講/.test(course.statusNote)
                                  ? 'makeup'
                                  : 'room'
                            }`}
                            style={{ padding: '7px 10px', fontSize: 12.5 }}
                          >
                            <span className="status-banner-when" style={{ fontSize: 13 }}>
                              {course.statusNote}
                            </span>
                          </div>
                        )}

                        <div>
                          <div className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>
                            {course.code}
                            {course.credits > 0 ? ` · ${course.credits}単位` : ''}
                          </div>
                          <div
                            style={{
                              fontSize: 16,
                              fontWeight: 700,
                              marginTop: 2,
                              textDecoration: isCancelled ? 'line-through' : 'none',
                            }}
                          >
                            {course.title}
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: 12,
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <MapPin size={13} />
                            {course.campus} {course.room}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <User size={13} />
                            {course.instructor}
                          </span>
                        </div>

                        {/* Minimal Attendance Bar (only when attendance sessions exist) */}
                        {course.totalSessions > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div
                              style={{
                                flex: 1,
                                height: 3,
                                borderRadius: 99,
                                background: 'var(--bg-muted)',
                                overflow: 'hidden',
                              }}
                            >
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${course.attendanceRate}%` }}
                                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                                style={{
                                  height: '100%',
                                  background: 'var(--ink)',
                                  borderRadius: 99,
                                }}
                              />
                            </div>
                            <span className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>
                              出席 {course.attendanceRate}%
                            </span>
                          </div>
                        )}
                      </motion.button>
                    );
                  })}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          ) : (
            <motion.div
              key="week-view"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.2 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              {/* Week Header Row */}
              <div className="week-grid">
                <div />
                {days.map((d) => (
                  <div
                    key={d.key}
                    style={{
                      textAlign: 'center',
                      fontSize: 11.5,
                      fontWeight: 700,
                      paddingBottom: 4,
                      color: d.key === initialDay ? 'var(--ink)' : 'var(--ink-muted)',
                    }}
                  >
                    {d.short}
                  </div>
                ))}
              </div>

              {/* Periods x Days */}
              {periods.map((period) => (
                <div key={period} className="week-grid">
                  <div
                    className="mono"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 10.5,
                      fontWeight: 600,
                      color: 'var(--ink-muted)',
                    }}
                  >
                    <span>{period}</span>
                    <span className="week-period-time">{PERIOD_TIMES[period].start}</span>
                  </div>

                  {days.map((day) => {
                    const course = portal.courses.find((c) => c.day === day.key && c.period === period);
                    if (!course) {
                      return <div key={day.key} className="week-cell empty" />;
                    }
                    const stateClass =
                      course.status === 'room_changed'
                        ? 'changed'
                        : course.status === 'cancelled'
                          ? 'cancelled'
                          : '';

                    return (
                      <motion.button
                        key={course.id}
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={() => onSelectCourse(course)}
                        className={`week-cell filled ${stateClass}`}
                      >
                        <span className="week-cell-title">
                          {course.title}
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%' }}>
                          <span className="week-cell-room mono">
                            {course.room}
                          </span>
                          <span className="week-cell-instructor">
                            {course.instructor}
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              ))}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: 14,
                  fontSize: 11,
                  color: 'var(--ink-muted)',
                  marginTop: 4,
                }}
              >
                <span>黒反転 = 教室変更</span>
                <span>点線 = 休講</span>
                <span>タップで詳細</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </motion.div>
  );
}
