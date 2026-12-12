import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { DAY_META, PERIOD_TIMES } from '../data/demoData';
import type { CourseItem, DayKey, MenuLinkItem, PortalPayload } from '../types';

interface TimetableViewProps {
  portal: PortalPayload;
  initialDay: DayKey;
  onSelectCourse: (course: CourseItem) => void;
  onOpenLiveLink: (url?: string | null, postback?: { eventTarget: string; eventArgument: string } | null) => void;
  onCopyDiagnostics?: () => void;
}

export function TimetableView({
  portal,
  initialDay,
  onSelectCourse,
  onOpenLiveLink,
  onCopyDiagnostics,
}: TimetableViewProps) {
  const days = DAY_META;
  const periods: (1 | 2 | 3 | 4 | 5 | 6)[] = [1, 2, 3, 4, 5, 6];

  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [selectedDay, setSelectedDay] = useState<DayKey>(initialDay);

  const dayCourses = portal.courses
    .filter((c) => c.day === selectedDay)
    .sort((a, b) => a.period - b.period);

  const liveTimetableLinks: MenuLinkItem[] = portal.menuLinks.filter((m) =>
    /時間割|履修|授業|シラバス/.test(m.label)
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Compact Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ fontSize: 13, color: 'var(--ink-secondary)', fontWeight: 500 }}>
          {portal.profile.year || '履修中の授業'}
        </span>

        <div className="segmented">
          {(
            [
              { id: 'day', label: '日別' },
              { id: 'week', label: '週間' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={`segmented-btn ${viewMode === tab.id ? 'active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Fallback if no courses parsed */}
      {portal.courses.length === 0 ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>時間割を自動取得できませんでした</div>
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
            下のリンクからCCS2の時間割ページを直接開けます。
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {liveTimetableLinks.length > 0 ? (
              liveTimetableLinks.map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onOpenLiveLink(link.url, link.postback)}
                  className="btn-secondary"
                  style={{ justifyContent: 'space-between', padding: '0 14px' }}
                >
                  <span>{link.label}</span>
                  <ChevronRight size={15} />
                </button>
              ))
            ) : (
              <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                メニュータブからCCS2ページへアクセスできます。
              </div>
            )}
            {portal.mode === 'live' && onCopyDiagnostics && (
              <button
                type="button"
                onClick={onCopyDiagnostics}
                style={{
                  marginTop: 4,
                  fontSize: 12,
                  color: 'var(--ink-muted)',
                  textAlign: 'left',
                  textDecoration: 'underline',
                }}
              >
                構造データをコピー
              </button>
            )}
          </div>
        </div>
      ) : viewMode === 'day' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* 7-Day Selector */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: 4,
              padding: 4,
              borderRadius: 12,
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
                    padding: '7px 2px',
                    borderRadius: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 3,
                    background: active ? 'var(--accent)' : 'transparent',
                    color: active ? '#ffffff' : 'var(--ink-secondary)',
                    transition: 'background-color 0.15s ease, color 0.15s ease',
                  }}
                >
                  <span style={{ fontSize: 13.5, fontWeight: 700 }}>{day.short}</span>
                  <span
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: '50%',
                      background: count > 0 ? 'currentColor' : 'transparent',
                      opacity: active ? 0.9 : 0.4,
                    }}
                  />
                </button>
              );
            })}
          </div>

          {/* Period List */}
          <div className="group-card">
            {periods.map((period, idx) => {
              const course = dayCourses.find((c) => c.period === period);
              const time = PERIOD_TIMES[period];

              if (!course) {
                return (
                  <div key={period}>
                    <div
                      className="list-row"
                      style={{ padding: '10px 14px', color: 'var(--ink-muted)', fontSize: 12.5 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span className="tabular" style={{ width: 28, fontWeight: 600 }}>
                          {period}限
                        </span>
                        <span className="tabular">{time.start}–{time.end}</span>
                      </div>
                      <span style={{ fontSize: 12 }}>空き</span>
                    </div>
                    {idx < periods.length - 1 && <div className="hairline" />}
                  </div>
                );
              }

              const isCancelled = course.status === 'cancelled';

              return (
                <div key={period}>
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
                      <span style={{ fontSize: 13.5, fontWeight: 700 }}>{period}限</span>
                      <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{course.startTime}</span>
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            fontSize: 14.5,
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
                      <div
                        style={{
                          marginTop: 2,
                          fontSize: 12,
                          color: 'var(--ink-secondary)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span>{course.room}</span>
                        <span>·</span>
                        <span>{course.instructor}</span>
                        {course.totalSessions > 0 && (
                          <>
                            <span>·</span>
                            <span className="tabular">出席 {course.attendanceRate}%</span>
                          </>
                        )}
                      </div>
                    </div>

                    <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  </button>
                  {idx < periods.length - 1 && <div className="hairline" />}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="week-grid">
            <div />
            {days.map((d) => (
              <div
                key={d.key}
                style={{
                  textAlign: 'center',
                  fontSize: 11.5,
                  fontWeight: 700,
                  paddingBottom: 2,
                  color: d.key === initialDay ? 'var(--accent-ink)' : 'var(--ink-muted)',
                }}
              >
                {d.short}
              </div>
            ))}
          </div>

          {periods.map((period) => (
            <div key={period} className="week-grid">
              <div
                className="tabular"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 11,
                  fontWeight: 600,
                  color: 'var(--ink-muted)',
                }}
              >
                {period}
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
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => onSelectCourse(course)}
                    className={`week-cell filled ${stateClass}`}
                  >
                    <span
                      style={{
                        fontSize: 9.5,
                        fontWeight: 700,
                        lineHeight: 1.25,
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {course.title}
                    </span>
                    <span
                      style={{
                        fontSize: 8.5,
                        opacity: 0.78,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        width: '100%',
                      }}
                    >
                      {course.room}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: 14,
              fontSize: 11.5,
              color: 'var(--ink-muted)',
              marginTop: 4,
            }}
          >
            <span>黄枠＝教室変更</span>
            <span>赤点線＝休講</span>
          </div>
        </div>
      )}
    </div>
  );
}
