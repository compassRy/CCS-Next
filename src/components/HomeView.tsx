import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  Calendar,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  User,
  Check,
  Radio,
  FileText,
  Mail,
} from 'lucide-react';
import { isDirectCcsSubmissionUrl } from '../utils/ccsLinks';
import { isRecentNotificationDate } from '../utils/dates';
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
}

const stagger = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.055 },
  },
};

const fadeUp = {
  hidden: { opacity: 0, y: 14 },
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
}: HomeViewProps) {
  const now = new Date();
  const weekdaysJa = ['日', '月', '火', '水', '木', '金', '土'];
  const dateTag = `${now.getMonth() + 1}月${now.getDate()}日（${weekdaysJa[now.getDay()]}）`;

  const todayCourses = portal.courses
    .filter((c) => c.day === todayKey)
    .sort((a, b) => a.period - b.period);

  const fallbackDay =
    todayCourses.length === 0
      ? (['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const).find((d) =>
          portal.courses.some((c) => c.day === d)
        ) || null
      : null;

  const displayCourses =
    todayCourses.length > 0
      ? todayCourses
      : fallbackDay
        ? portal.courses.filter((c) => c.day === fallbackDay).sort((a, b) => a.period - b.period)
        : [];

  const nextCourse =
    todayCourses.find((c) => c.status !== 'cancelled') ||
    displayCourses.find((c) => c.status !== 'cancelled') ||
    portal.courses[0] ||
    null;

  const pendingAssignments = portal.assignments.filter((a) => !a.completed);
  const pendingSurveys = (portal.surveys || []).filter((s) => !s.completed);

  return (
    <motion.div
      variants={stagger}
      initial="hidden"
      animate="visible"
      className="home-grid"
    >
      {/* Masthead Greeting */}
      <motion.section variants={fadeUp} className="home-full" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div
          className="mono"
          style={{
            fontSize: 11,
            letterSpacing: '0.12em',
            color: 'var(--ink-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>{dateTag}</span>
          {portal.profile.campus && <span>{portal.profile.campus}</span>}
        </div>
        <h2
          style={{
            margin: 0,
            fontSize: 24,
            fontWeight: 700,
            letterSpacing: '-0.025em',
            lineHeight: 1.25,
          }}
        >
          {portal.profile.name}
          {portal.profile.year && (
            <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--ink-muted)', marginLeft: 8 }}>
              {portal.profile.year}
            </span>
          )}
        </h2>
      </motion.section>

      {/* Left Column: Hero Next Class, Alerts, Today's Timeline */}
      <div className="home-col">
        {/* Hero Card: NEXT CLASS (or Live CCS2 Status Hero) */}
      {nextCourse ? (
        <motion.section
          variants={fadeUp}
          whileTap={{ scale: 0.98 }}
          onClick={() => onSelectCourse(nextCourse)}
          className="hero-card dot-surface-inverted"
          style={{ cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
            <span className="tag tag-inv mono" style={{ fontSize: 10, letterSpacing: '0.06em' }}>
              次の授業 · {nextCourse.period}限
            </span>
            <span
              className="mono"
              style={{ fontSize: 12, color: 'var(--inverted-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              {nextCourse.startTime}–{nextCourse.endTime}
              <ArrowUpRight size={14} />
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="mono" style={{ fontSize: 11, color: 'var(--inverted-muted)' }}>
              {nextCourse.code}
            </div>
            <h3
              style={{
                margin: 0,
                fontSize: 22,
                fontWeight: 700,
                letterSpacing: '-0.02em',
                lineHeight: 1.25,
              }}
            >
              {nextCourse.title}
            </h3>
          </div>

          {nextCourse.status === 'room_changed' && nextCourse.statusNote && (
            <div
              style={{
                marginTop: 14,
                padding: '8px 11px',
                borderRadius: 11,
                border: '1px solid var(--inverted-border)',
                fontSize: 12,
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: 7,
              }}
            >
              <Radio size={13} />
              <span>{nextCourse.statusNote}</span>
            </div>
          )}

          <div
            style={{
              marginTop: 18,
              paddingTop: 14,
              borderTop: '1px solid var(--inverted-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 12,
              color: 'var(--inverted-muted)',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--inverted-ink)', fontWeight: 500 }}>
              <MapPin size={13} />
              {nextCourse.campus} · {nextCourse.room}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <User size={13} />
              {nextCourse.instructor}
            </span>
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
            <span className="tag tag-inv mono" style={{ fontSize: 10, letterSpacing: '0.08em' }}>
              CCS 接続済み
            </span>
            <ArrowUpRight size={16} />
          </div>
          <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
            {portal.pageTitle || 'CCS ポータルに接続済み'}
          </h3>
          <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--inverted-muted)', lineHeight: 1.6 }}>
            取得したメニュー {portal.menuLinks.length} 件・お知らせ {portal.notices.length} 件を閲覧できます。
          </p>
        </motion.section>
      )}

      {/* Class Alerts (休講・教室変更・補講) */}
      {portal.alerts.length > 0 && (
        <motion.section variants={fadeUp}>
          <div className="section-header">
            <span className="section-title">授業変更</span>
            <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              {portal.alerts.length}件
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {portal.alerts.map((alert) => {
              const idMatch = alert.url?.match(/[?&]jugyou_id=([^&#]+)/i);
              const jugyouId = idMatch ? decodeURIComponent(idMatch[1]) : '';
              const matchedCourse =
                (jugyouId && portal.courses.find((c) => c.url?.includes(`jugyou_id=${jugyouId}`))) ||
                (alert.url ? portal.courses.find((c) => c.url === alert.url) : undefined) ||
                null;
              const isNavigable = Boolean(matchedCourse || alert.url || alert.postback);

              return (
                <motion.div
                  key={alert.id}
                  whileTap={{ scale: 0.985 }}
                  onClick={() => {
                    if (matchedCourse) {
                      onSelectCourse(matchedCourse);
                    } else if (alert.url || alert.postback) {
                      onOpenLiveLink(alert.url, alert.postback);
                    } else {
                      onJumpTab('notices');
                    }
                  }}
                  className="card card-interactive"
                  style={{ padding: '13px 15px', display: 'flex', alignItems: 'center', gap: 12 }}
                >
                  <span
                    className={`tag ${alert.type === 'cancel' || alert.type === 'makeup' ? 'tag-solid' : ''}`}
                    style={{ fontSize: 10, flexShrink: 0 }}
                  >
                    {alertLabel(alert.type)}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {matchedCourse?.title || alert.course}
                      </span>
                      <span className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)', flexShrink: 0 }}>
                        {alert.date}
                      </span>
                    </div>
                    <p
                      style={{
                        margin: '3px 0 0',
                        fontSize: 12,
                        color: 'var(--ink-secondary)',
                        lineHeight: 1.45,
                      }}
                    >
                      {matchedCourse
                        ? `${alert.date ? `${alert.date} ` : ''}${alertLabel(alert.type)}${matchedCourse.room ? ` · ${matchedCourse.room}` : ''}`
                        : alert.detail}
                    </p>
                  </div>
                  {isNavigable && <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />}
                </motion.div>
              );
            })}
          </div>
        </motion.section>
      )}

      {/* Today's / Next Day's Timeline */}
      {displayCourses.length > 0 && (
        <motion.section variants={fadeUp}>
          <div className="section-header">
            <span className="section-title">
              {todayCourses.length > 0 ? '今日の時間割' : '次の授業日の時間割'}
            </span>
            <button type="button" className="section-link" onClick={() => onJumpTab('timetable')}>
              すべて見る <ChevronRight size={14} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {displayCourses.map((course) => {
              const isCancelled = course.status === 'cancelled';
              return (
                <motion.button
                  key={course.id}
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={() => onSelectCourse(course)}
                  className="card card-interactive"
                  style={{
                    padding: '14px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    textAlign: 'left',
                    width: '100%',
                    opacity: isCancelled ? 0.58 : 1,
                    borderStyle: isCancelled ? 'dashed' : 'solid',
                  }}
                >
                  <div
                    style={{
                      width: 46,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      borderRight: '1px solid var(--border)',
                      paddingRight: 12,
                      flexShrink: 0,
                    }}
                  >
                    <span className="mono" style={{ fontSize: 16, fontWeight: 700, lineHeight: 1 }}>
                      {course.period}
                    </span>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)', marginTop: 4 }}>
                      {course.startTime}
                    </span>
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          textDecoration: isCancelled ? 'line-through' : 'none',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {course.title}
                      </span>
                      {course.status === 'room_changed' && (
                        <span className="tag tag-solid" style={{ fontSize: 9, padding: '2px 6px' }}>
                          教室変更
                        </span>
                      )}
                      {isCancelled && (
                        <span className="tag tag-dashed" style={{ fontSize: 9, padding: '2px 6px' }}>
                          休講
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        marginTop: 4,
                        fontSize: 12,
                        color: 'var(--ink-secondary)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
                      <span>{course.room}</span>
                      <span style={{ color: 'var(--ink-faint)' }}>·</span>
                      <span>{course.instructor}</span>
                    </div>
                  </div>

                  <ChevronRight size={16} color="var(--ink-muted)" />
                </motion.button>
              );
            })}
          </div>
        </motion.section>
      )}

      {calendar && (() => {
        const now = new Date();
        const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const activeDays = calendar.days.filter((d) => !d.isOtherMonth);
        const upcomingDays = activeDays.filter((d) => d.date >= todayIso);
        const chapelSource = (upcomingDays.length > 0 ? upcomingDays : activeDays).flatMap((d) =>
          d.events
            .filter((ev) => ev.kind === 'chapel' || ev.kind === 'event')
            .map((ev) => ({ day: d, event: ev }))
        );
        const holidaySource = (upcomingDays.length > 0 ? upcomingDays : activeDays).filter(
          (d) => Boolean(d.dayLabel) || (!d.isWeekend && (d.isHoliday || d.isBreak || d.isExam))
        );
        const previewChapels = chapelSource.slice(0, 3);
        const previewHolidays = holidaySource.slice(0, 3);
        if (previewChapels.length === 0 && previewHolidays.length === 0) return null;

        const fmtShort = (iso: string) => {
          const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
          return m ? `${Number(m[2])}/${Number(m[3])}` : iso;
        };

        return (
          <motion.section variants={fadeUp}>
            <div className="section-header">
              <span className="section-title">チャペル・休日予定</span>
              <button type="button" className="section-link" onClick={onOpenCalendar}>
                カレンダーへ <ChevronRight size={14} />
              </button>
            </div>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {previewChapels.map(({ day, event }) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={onOpenCalendar}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 10,
                    textAlign: 'left',
                    padding: '4px 0',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="tag tag-solid">{fmtShort(day.date)}</span>
                      {event.campus ? <span className="tag">{event.campus}</span> : null}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.4 }}>
                      {event.title}
                    </div>
                  </div>
                  <Calendar size={14} color="var(--ink-muted)" style={{ flexShrink: 0, marginTop: 4 }} />
                </button>
              ))}

              {previewChapels.length > 0 && previewHolidays.length > 0 ? (
                <div className="hairline" />
              ) : null}

              {previewHolidays.map((day) => {
                const badge = day.isExam ? '試験' : day.isBreak ? '休暇' : day.isHoliday ? '休日' : '行事';
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={onOpenCalendar}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      textAlign: 'left',
                      padding: '2px 0',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <span className="tag">{fmtShort(day.date)}</span>
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {day.dayLabel || badge}
                      </span>
                    </div>
                    <span className="tag">{badge}</span>
                  </button>
                );
              })}
            </div>
          </motion.section>
        );
      })()}
      </div>

      {/* Right Column: Assignments, Surveys, CCS Messages, Latest Notices */}
      <div className="home-col">
        {/* Assignments / Deadlines */}
      {portal.assignments.length > 0 && (
        <motion.section variants={fadeUp}>
          <div className="section-header">
            <span className="section-title">課題・提出期限</span>
            <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              残り {pendingAssignments.length}
            </span>
          </div>

          <div className="card" style={{ padding: 6 }}>
            {portal.assignments.map((item: AssignmentItem, idx) => (
              <div key={item.id}>
                <div
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    borderRadius: 14,
                  }}
                >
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
                        width: 22,
                        height: 22,
                        borderRadius: 7,
                        border: '1.5px solid var(--border-strong)',
                        display: 'grid',
                        placeItems: 'center',
                        color: 'var(--inverted-ink)',
                      }}
                    >
                      {item.completed && (
                        <motion.span
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                          style={{ display: 'grid', placeItems: 'center' }}
                        >
                          <Check size={13} strokeWidth={2.8} />
                        </motion.span>
                      )}
                    </motion.div>
                  </button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.985 }}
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
                      padding: '4px 2px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0, opacity: item.completed ? 0.45 : 1 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          textDecoration: item.completed ? 'line-through' : 'none',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.title}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {item.courseTitle}
                      </div>
                    </div>

                    <span
                      className={`mono tag ${item.urgent && !item.completed ? 'tag-solid' : ''}`}
                      style={{ fontSize: 10, padding: '3px 8px' }}
                    >
                      <Clock size={10} />
                      {item.completed ? '完了' : item.dueLabel}
                    </span>

                    {(item.url || item.postback) && (
                      <ExternalLink size={14} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                    )}
                  </motion.button>
                </div>
                {idx < portal.assignments.length - 1 && (
                  <div className="hairline" style={{ margin: '0 12px', width: 'auto' }} />
                )}
              </div>
            ))}
          </div>
        </motion.section>
      )}

      {/* Surveys / Questionnaires */}
      {(portal.surveys || []).length > 0 && (
        <motion.section variants={fadeUp}>
          <div className="section-header">
            <span className="section-title">アンケート</span>
            <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              残り {pendingSurveys.length}
            </span>
          </div>

          <div className="card" style={{ padding: 6 }}>
            {(portal.surveys || []).map((item: SurveyItem, idx) => {
              const surveyContent = (
                <>
                  <div style={{ flex: 1, minWidth: 0, opacity: item.completed ? 0.45 : 1 }}>
                    <div
                      style={{
                        fontSize: 13,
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
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {item.courseTitle}
                      </div>
                    )}
                  </div>

                  <span
                    className={`mono tag ${item.urgent && !item.completed ? 'tag-solid' : ''}`}
                    style={{ fontSize: 10, padding: '3px 8px' }}
                  >
                    <Clock size={10} />
                    {item.completed ? '回答済' : item.dueLabel}
                  </span>

                  {(item.url || item.postback) && (
                    <ExternalLink size={14} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  )}
                </>
              );

              return (
                <div key={item.id}>
                  {item.url ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        width: '100%',
                        padding: '12px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        textAlign: 'left',
                        borderRadius: 14,
                      }}
                    >
                      {surveyContent}
                    </a>
                  ) : (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => {
                        if (item.postback) {
                          onOpenLiveLink(null, item.postback);
                        } else {
                          onToggleSurvey(item.id);
                        }
                      }}
                      style={{
                        width: '100%',
                        padding: '12px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        textAlign: 'left',
                        borderRadius: 14,
                      }}
                    >
                      {surveyContent}
                    </motion.button>
                  )}
                  {idx < (portal.surveys || []).length - 1 && (
                    <div className="hairline" style={{ margin: '0 12px', width: 'auto' }} />
                  )}
                </div>
              );
            })}
          </div>
        </motion.section>
      )}

      {/* Latest CCS Messages Preview */}
      {latestMessages.length > 0 && (
        <motion.section variants={fadeUp}>
          <div className="section-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="section-title">CCSメッセージ</span>
              {recentMessageCount > 0 && (
                <span className="tag tag-solid mono" style={{ fontSize: 10, padding: '2px 7px' }}>
                  新着 {recentMessageCount}件
                </span>
              )}
            </div>
            <button type="button" className="section-link" onClick={() => onJumpTab('messages')}>
              すべて見る <ChevronRight size={14} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {latestMessages.slice(0, 3).map((msg) => (
              <motion.button
                key={msg.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => (onSelectMessage ? onSelectMessage(msg) : onJumpTab('messages'))}
                className="card card-interactive"
                style={{ padding: '13px 15px', textAlign: 'left', width: '100%' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    {isRecentNotificationDate(msg.date, 3) && (
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: 'var(--ink)',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <span className="tag" style={{ fontSize: 10, padding: '1px 7px' }}>
                      {msg.category}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        color: 'var(--ink-secondary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {msg.courseName || msg.sender}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>
                      {msg.date}
                    </span>
                    <Mail size={12} color="var(--ink-muted)" />
                  </div>
                </div>
                <div
                  style={{
                    marginTop: 6,
                    fontSize: 13,
                    fontWeight: msg.unread ? 700 : 600,
                    lineHeight: 1.4,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {msg.subject}
                </div>
              </motion.button>
            ))}
          </div>
        </motion.section>
      )}

      {/* Latest Notices Preview */}
      {portal.notices.length > 0 && (
        <motion.section variants={fadeUp}>
          <div className="section-header">
            <span className="section-title">最新のお知らせ</span>
            <button type="button" className="section-link" onClick={() => onJumpTab('notices')}>
              一覧へ <ChevronRight size={14} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {portal.notices.slice(0, 3).map((notice) => (
              <motion.button
                key={notice.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => onSelectNotice(notice)}
                className="card card-interactive"
                style={{ padding: '14px 16px', textAlign: 'left', width: '100%' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    {notice.unread && (
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: 'var(--ink)',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      {notice.date}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>{notice.sender}</span>
                  </div>
                  <FileText size={13} color="var(--ink-muted)" />
                </div>
                <div
                  style={{
                    marginTop: 6,
                    fontSize: 13,
                    fontWeight: 600,
                    lineHeight: 1.45,
                  }}
                >
                  {notice.title}
                </div>
              </motion.button>
            ))}
          </div>
        </motion.section>
      )}

      </div>
    </motion.div>
  );
}
