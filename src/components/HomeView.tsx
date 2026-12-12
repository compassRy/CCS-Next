import { Check, ChevronRight } from 'lucide-react';
import type {
  AssignmentItem,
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
  onSelectCourse: (course: CourseItem) => void;
  onSelectNotice: (notice: NoticeItem) => void;
  onToggleAssignment: (id: string) => void;
  onToggleSurvey: (id: string) => void;
  onJumpTab: (tab: 'timetable' | 'notices' | 'portal') => void;
  onOpenLiveLink: (url?: string | null, postback?: { eventTarget: string; eventArgument: string } | null) => void;
}

function alertLabel(type: ClassAlert['type']) {
  if (type === 'cancel') return '休講';
  if (type === 'makeup') return '補講';
  return '教室変更';
}

export function HomeView({
  portal,
  todayKey,
  onSelectCourse,
  onSelectNotice,
  onToggleAssignment,
  onToggleSurvey,
  onJumpTab,
  onOpenLiveLink,
}: HomeViewProps) {
  const now = new Date();
  const weekdaysJa = ['日', '月', '火', '水', '木', '金', '土'];
  const dateLabel = `${now.getMonth() + 1}月${now.getDate()}日（${weekdaysJa[now.getDay()]}）`;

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header Date & Student Name */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <div
          className="tabular"
          style={{
            fontSize: 12.5,
            color: 'var(--ink-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span>{dateLabel}</span>
          {portal.profile.year && <span>{portal.profile.year}</span>}
        </div>
        <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.3 }}>
          {portal.profile.name}
        </div>
      </section>

      {/* Class Alerts (休講・教室変更・補講) */}
      {portal.alerts.length > 0 && (
        <section>
          <div className="section-header">
            <span className="section-title">授業変更</span>
            <span className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              {portal.alerts.length}件
            </span>
          </div>

          <div className="group-card">
            {portal.alerts.map((alert, idx) => (
              <div key={alert.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (alert.url || alert.postback) {
                      onOpenLiveLink(alert.url, alert.postback);
                    } else {
                      onJumpTab('notices');
                    }
                  }}
                  className="list-row list-row-interactive"
                  style={{ alignItems: 'flex-start' }}
                >
                  <span
                    className={alert.type === 'cancel' ? 'badge-danger' : 'badge-warn'}
                    style={{ marginTop: 2 }}
                  >
                    {alertLabel(alert.type)}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 13.5,
                          fontWeight: 600,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {alert.course}
                      </span>
                      <span className="tabular" style={{ fontSize: 11.5, color: 'var(--ink-muted)', flexShrink: 0 }}>
                        {alert.date}
                      </span>
                    </div>
                    <p
                      style={{
                        margin: '2px 0 0',
                        fontSize: 12.5,
                        color: 'var(--ink-secondary)',
                        lineHeight: 1.45,
                      }}
                    >
                      {alert.detail}
                    </p>
                  </div>
                </button>
                {idx < portal.alerts.length - 1 && <div className="hairline" />}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Next Class Summary */}
      {nextCourse ? (
        <button
          type="button"
          onClick={() => onSelectCourse(nextCourse)}
          className="next-class-card"
        >
          <div
            className="tabular"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 12,
              color: 'var(--accent-ink)',
              fontWeight: 600,
              marginBottom: 4,
            }}
          >
            <span>次の授業・{nextCourse.period}限</span>
            <span>{nextCourse.startTime}–{nextCourse.endTime}</span>
          </div>
          <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.3 }}>
            {nextCourse.title}
          </div>
          {nextCourse.status === 'room_changed' && nextCourse.statusNote && (
            <div style={{ marginTop: 6 }}>
              <span className="badge-warn">{nextCourse.statusNote}</span>
            </div>
          )}
          <div style={{ marginTop: 6, fontSize: 12.5, color: 'var(--ink-secondary)' }}>
            {nextCourse.room} · {nextCourse.instructor}
          </div>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onJumpTab('portal')}
          className="card"
          style={{ textAlign: 'left', width: '100%' }}
        >
          <div style={{ fontSize: 15, fontWeight: 600 }}>時間割データを取得できませんでした</div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4 }}>
            メニューからCCS2の各ページを開けます。
          </div>
        </button>
      )}

      {/* Today's / Next Day's Timetable */}
      {displayCourses.length > 0 && (
        <section>
          <div className="section-header">
            <span className="section-title">
              {todayCourses.length > 0 ? '今日の時間割' : '次の授業日の時間割'}
            </span>
            <button type="button" className="section-link" onClick={() => onJumpTab('timetable')}>
              すべて見る
              <ChevronRight size={14} />
            </button>
          </div>

          <div className="group-card">
            {displayCourses.map((course, idx) => {
              const isCancelled = course.status === 'cancelled';
              return (
                <div key={course.id}>
                  <button
                    type="button"
                    onClick={() => onSelectCourse(course)}
                    className="list-row list-row-interactive"
                    style={{ opacity: isCancelled ? 0.6 : 1 }}
                  >
                    <div
                      className="tabular"
                      style={{
                        width: 44,
                        flexShrink: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                      }}
                    >
                      <span style={{ fontSize: 13.5, fontWeight: 700 }}>{course.period}限</span>
                      <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{course.startTime}</span>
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
                        {course.status === 'room_changed' && <span className="badge-warn">教室変更</span>}
                        {isCancelled && <span className="badge-danger">休講</span>}
                      </div>
                      <div style={{ marginTop: 2, fontSize: 12, color: 'var(--ink-secondary)' }}>
                        {course.room} · {course.instructor}
                      </div>
                    </div>

                    <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  </button>
                  {idx < displayCourses.length - 1 && <div className="hairline" />}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Assignments */}
      {portal.assignments.length > 0 && (
        <section>
          <div className="section-header">
            <span className="section-title">課題</span>
            <span className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              残り {pendingAssignments.length}件
            </span>
          </div>

          <div className="group-card">
            {portal.assignments.map((item: AssignmentItem, idx) => (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() => onToggleAssignment(item.id)}
                  className="list-row list-row-interactive"
                >
                  <div
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 5,
                      border: `1.5px solid ${item.completed ? 'var(--accent)' : 'var(--border-strong)'}`,
                      background: item.completed ? 'var(--accent)' : 'transparent',
                      display: 'grid',
                      placeItems: 'center',
                      color: '#ffffff',
                      flexShrink: 0,
                    }}
                  >
                    {item.completed && <Check size={12} strokeWidth={3} />}
                  </div>

                  <div style={{ flex: 1, minWidth: 0, opacity: item.completed ? 0.45 : 1 }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: 600,
                        textDecoration: item.completed ? 'line-through' : 'none',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                      {item.courseTitle}
                    </div>
                  </div>

                  <span
                    className={`tabular ${item.urgent && !item.completed ? 'badge-danger' : 'badge-neutral'}`}
                  >
                    {item.completed ? '完了' : item.dueLabel}
                  </span>
                </button>
                {idx < portal.assignments.length - 1 && <div className="hairline" />}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Surveys */}
      {(portal.surveys || []).length > 0 && (
        <section>
          <div className="section-header">
            <span className="section-title">アンケート</span>
            <span className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              残り {pendingSurveys.length}件
            </span>
          </div>

          <div className="group-card">
            {(portal.surveys || []).map((item: SurveyItem, idx) => (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (item.url || item.postback) {
                      onOpenLiveLink(item.url, item.postback);
                    } else {
                      onToggleSurvey(item.id);
                    }
                  }}
                  className="list-row list-row-interactive"
                >
                  <div style={{ flex: 1, minWidth: 0, opacity: item.completed ? 0.45 : 1 }}>
                    <div
                      style={{
                        fontSize: 13.5,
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
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {item.courseTitle}
                      </div>
                    )}
                  </div>

                  <span
                    className={`tabular ${item.urgent && !item.completed ? 'badge-warn' : 'badge-neutral'}`}
                  >
                    {item.completed ? '回答済' : item.dueLabel}
                  </span>

                  {(item.url || item.postback) && (
                    <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  )}
                </button>
                {idx < (portal.surveys || []).length - 1 && <div className="hairline" />}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Latest Notices */}
      {portal.notices.length > 0 && (
        <section>
          <div className="section-header">
            <span className="section-title">最新のお知らせ</span>
            <button type="button" className="section-link" onClick={() => onJumpTab('notices')}>
              一覧へ
              <ChevronRight size={14} />
            </button>
          </div>

          <div className="group-card">
            {portal.notices.slice(0, 4).map((notice, idx) => (
              <div key={notice.id}>
                <button
                  type="button"
                  onClick={() => onSelectNotice(notice)}
                  className="list-row list-row-interactive"
                  style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    {notice.unread && (
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: 'var(--accent)',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <span className="tabular">{notice.date}</span>
                    <span>{notice.sender}</span>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: notice.unread ? 700 : 500, lineHeight: 1.4 }}>
                    {notice.title}
                  </div>
                </button>
                {idx < Math.min(portal.notices.length, 4) - 1 && <div className="hairline" />}
              </div>
            ))}
          </div>
        </section>
      )}

      {portal.mode === 'demo' && (
        <p style={{ margin: '4px 0 0', textAlign: 'center', fontSize: 12, color: 'var(--ink-muted)' }}>
          デモデータを表示しています
        </p>
      )}
    </div>
  );
}
