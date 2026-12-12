import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { CalendarDayItem, CalendarEventItem, CalendarMonthData } from '../types';

interface CalendarViewProps {
  calendar: CalendarMonthData | null;
  loading: boolean;
  error: string | null;
  activeYm: string;
  onChangeMonth: (ym?: string) => void;
  onOpenEvent: (event: CalendarEventItem) => void;
}

type CalendarFilter = 'all' | 'chapel' | 'holiday' | 'academic';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const;

function shiftYm(ym: string, delta: number): string {
  if (!/^\d{6}$/.test(ym)) {
    const now = new Date();
    return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(4, 6)) - 1;
  const d = new Date(year, month + delta, 1);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getCurrentYm(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatJpDate(dateIso: string): string {
  const m = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateIso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const w = WEEKDAYS[d.getDay()];
  return `${Number(m[2])}月${Number(m[3])}日(${w})`;
}

function formatShortDate(dateIso: string): string {
  const m = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateIso;
  return `${Number(m[2])}/${Number(m[3])}`;
}

function getDayStatusLabel(day: CalendarDayItem): string | null {
  if (day.isExam) return '試験';
  if (day.isBreak) return '休暇';
  if (day.isHoliday && !day.isWeekend) return '休日';
  return null;
}

function filterDayEvents(events: CalendarEventItem[], filter: CalendarFilter): CalendarEventItem[] {
  if (filter === 'all') return events;
  if (filter === 'chapel') {
    return events.filter((e) => e.kind === 'chapel' || e.kind === 'event');
  }
  if (filter === 'academic') {
    return events.filter((e) => e.kind === 'lecture' || e.kind === 'club');
  }
  return [];
}

export function CalendarView({
  calendar,
  loading,
  error,
  activeYm,
  onChangeMonth,
  onOpenEvent,
}: CalendarViewProps) {
  const [filter, setFilter] = useState<CalendarFilter>('all');
  const [selectedDate, setSelectedDate] = useState<string>('');

  const displayYm = calendar?.ym || activeYm || getCurrentYm();
  const displayTitle = calendar?.label || `${displayYm.slice(0, 4)}年${Number(displayYm.slice(4, 6))}月`;

  useEffect(() => {
    if (!calendar?.days.length) return;
    const existsInGrid = calendar.days.some((d) => d.date === selectedDate);
    if (existsInGrid) return;

    const preferred =
      calendar.days.find((d) => !d.isOtherMonth && d.isToday) ||
      calendar.days.find(
        (d) => !d.isOtherMonth && d.events.some((e) => e.kind === 'chapel')
      ) ||
      calendar.days.find((d) => !d.isOtherMonth && Boolean(d.dayLabel)) ||
      calendar.days.find((d) => !d.isOtherMonth) ||
      calendar.days[0];

    if (preferred) {
      setSelectedDate(preferred.date);
    }
  }, [calendar, selectedDate]);

  const selectedDay = useMemo(() => {
    if (!calendar?.days.length) return null;
    return calendar.days.find((d) => d.date === selectedDate) || calendar.days[0];
  }, [calendar, selectedDate]);

  const chapelEntries = useMemo(() => {
    if (!calendar?.days.length) return [];
    const list: { day: CalendarDayItem; event: CalendarEventItem }[] = [];
    for (const day of calendar.days) {
      if (day.isOtherMonth) continue;
      for (const ev of day.events) {
        if (ev.kind === 'chapel' || ev.kind === 'event') {
          list.push({ day, event: ev });
        }
      }
    }
    return list;
  }, [calendar]);

  const holidayHighlights = useMemo(() => {
    if (!calendar?.days.length) return [];
    return calendar.days.filter(
      (d) =>
        !d.isOtherMonth &&
        (Boolean(d.dayLabel) || (!d.isWeekend && (d.isHoliday || d.isBreak || d.isExam)))
    );
  }, [calendar]);

  const selectedEvents = selectedDay ? filterDayEvents(selectedDay.events, filter) : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="cal-toolbar">
        <div className="cal-nav-group">
          <button
            type="button"
            className="btn-secondary"
            style={{ width: 'auto', height: 34, padding: '0 10px' }}
            disabled={loading || calendar?.hasPrev === false}
            onClick={() => onChangeMonth(shiftYm(displayYm, -1))}
            aria-label="前の月"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="cal-month-title">{displayTitle}</div>
          <button
            type="button"
            className="btn-secondary"
            style={{ width: 'auto', height: 34, padding: '0 10px' }}
            disabled={loading || calendar?.hasNext === false}
            onClick={() => onChangeMonth(shiftYm(displayYm, 1))}
            aria-label="次の月"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ width: 'auto', height: 34, padding: '0 12px', fontSize: 12 }}
            disabled={loading}
            onClick={() => onChangeMonth(getCurrentYm())}
          >
            当月
          </button>
          {loading ? (
            <RefreshCw size={15} className="spin" style={{ color: 'var(--ink-muted)', marginLeft: 4 }} />
          ) : null}
        </div>

        <div className="cal-filter-row">
          {(
            [
              { id: 'all', label: 'すべて' },
              { id: 'chapel', label: 'チャペル' },
              { id: 'holiday', label: '休日・休暇' },
              { id: 'academic', label: '授業・試験' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={`cal-filter-pill ${filter === chip.id ? 'active' : ''}`}
              onClick={() => setFilter(chip.id)}
            >
              {chip.label}
            </button>
          ))}
          {calendar?.annualPdfUrl ? (
            <a
              href={calendar.annualPdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="cal-filter-pill"
              style={{ textDecoration: 'none' }}
            >
              年間PDF
              <ExternalLink size={12} />
            </a>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginBottom: 10 }}>{error}</div>
          <button
            type="button"
            className="btn-secondary"
            style={{ width: 'auto', height: 36, padding: '0 14px' }}
            onClick={() => onChangeMonth(displayYm)}
          >
            再読み込み
          </button>
        </div>
      ) : null}

      {!calendar && loading ? (
        <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--ink-muted)', fontSize: 13 }}>
          CCSカレンダーを読み込み中...
        </div>
      ) : null}

      {calendar ? (
        <motion.div
          key={calendar.ym}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="cal-layout"
        >
          <div>
            <div className="cal-grid-wrap">
              <div className="cal-weekdays">
                {WEEKDAYS.map((w, i) => (
                  <div key={w} className={`cal-weekday ${i === 0 ? 'is-sun' : ''}`}>
                    {w}
                  </div>
                ))}
              </div>

              <div className="cal-grid">
                {calendar.days.map((day) => {
                  const isSelected = selectedDay?.date === day.date;
                  const visibleEvents = filterDayEvents(day.events, filter);
                  const statusBadge = getDayStatusLabel(day);
                  const matchesHolidayFilter =
                    filter !== 'holiday' ||
                    day.isHoliday ||
                    day.isBreak ||
                    day.isExam ||
                    Boolean(day.dayLabel);
                  const matchesChapelFilter =
                    filter !== 'chapel' || visibleEvents.length > 0;
                  const dimmed =
                    !isSelected &&
                    ((filter === 'holiday' && !matchesHolidayFilter) ||
                      (filter === 'chapel' && !matchesChapelFilter));

                  const cellClasses = [
                    'cal-cell',
                    day.isOtherMonth ? 'other-month' : '',
                    day.isToday ? 'is-today' : '',
                    day.isHoliday ? 'is-holiday' : '',
                    day.isBreak ? 'is-break' : '',
                    day.isExam ? 'is-exam' : '',
                    isSelected ? 'selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <button
                      key={day.date}
                      type="button"
                      className={cellClasses}
                      style={dimmed ? { opacity: 0.36 } : undefined}
                      onClick={() => setSelectedDate(day.date)}
                    >
                      <div className="cal-cell-head">
                        <span className="cal-day-num">{day.day}</span>
                        {statusBadge ? <span className="cal-day-badge">{statusBadge}</span> : null}
                      </div>

                      {day.dayLabel ? (
                        <div className="cal-day-label" title={day.dayLabel}>
                          {day.dayLabel}
                        </div>
                      ) : null}

                      {visibleEvents.length > 0 ? (
                        <>
                          <div className="cal-chips">
                            {visibleEvents.slice(0, 2).map((ev) => (
                              <span
                                key={ev.id}
                                className={`cal-chip ${ev.kind === 'chapel' ? 'kind-chapel' : ''}`}
                                title={ev.rawTitle}
                              >
                                {ev.kind === 'lecture' && ev.period
                                  ? `${ev.period}限 ${ev.title}`
                                  : ev.title}
                              </span>
                            ))}
                            {visibleEvents.length > 2 ? (
                              <span className="cal-chip">+{visibleEvents.length - 2}件</span>
                            ) : null}
                          </div>

                          <div className="cal-dots">
                            {visibleEvents.slice(0, 4).map((ev) => (
                              <span
                                key={ev.id}
                                className={`cal-dot ${ev.kind === 'chapel' ? 'kind-chapel' : ''}`}
                              />
                            ))}
                          </div>
                        </>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="cal-legend">
              <span className="cal-legend-item">
                <span className="cal-legend-swatch is-chapel" />
                チャペル
              </span>
              <span className="cal-legend-item">
                <span className="cal-legend-swatch is-holiday" />
                休日・土日祝
              </span>
              <span className="cal-legend-item">
                <span className="cal-legend-swatch is-break" />
                休暇期間
              </span>
              <span className="cal-legend-item">
                <span className="cal-legend-swatch is-exam" />
                試験・予備日
              </span>
            </div>
          </div>

          <div className="cal-side-panel">
            {selectedDay ? (
              <div className="card" style={{ padding: 14 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CalendarIcon size={15} />
                    <span style={{ fontSize: 15, fontWeight: 800 }}>
                      {formatJpDate(selectedDay.date)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 5 }}>
                    {selectedDay.isToday ? <span className="tag tag-solid">今日</span> : null}
                    {getDayStatusLabel(selectedDay) ? (
                      <span className="tag">{getDayStatusLabel(selectedDay)}</span>
                    ) : null}
                  </div>
                </div>

                {selectedDay.dayLabel ? (
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: 'var(--bg-muted)',
                      fontSize: 13,
                      fontWeight: 700,
                      marginBottom: 10,
                    }}
                  >
                    {selectedDay.dayLabel}
                  </div>
                ) : null}

                {selectedEvents.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', padding: '6px 0' }}>
                    {selectedDay.dayLabel ? 'この日のその他の予定はありません' : 'この日の予定はありません'}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {selectedEvents.map((ev) => {
                      const clickable = Boolean(ev.url || ev.postback || ev.courseId);
                      return (
                        <div
                          key={ev.id}
                          className={`cal-row ${clickable ? 'is-clickable' : ''}`}
                          onClick={clickable ? () => onOpenEvent(ev) : undefined}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                              <span className={`tag ${ev.kind === 'chapel' ? 'tag-solid' : ''}`}>
                                {ev.kind === 'chapel'
                                  ? 'チャペル'
                                  : ev.kind === 'lecture'
                                    ? ev.period
                                      ? `${ev.period}限`
                                      : '授業'
                                    : ev.kind === 'club'
                                      ? 'クラブ'
                                      : '行事'}
                              </span>
                              {ev.campus ? <span className="tag">{ev.campus}</span> : null}
                            </div>
                            <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.4 }}>
                              {ev.title}
                            </div>
                          </div>
                          {clickable ? (
                            <ChevronRight size={15} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}

            <div className="card" style={{ padding: 14 }}>
              <div className="section-header" style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={14} />
                  <span className="section-title">今月のチャペル予定</span>
                </div>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {chapelEntries.length}件
                </span>
              </div>

              {chapelEntries.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  今月のチャペル予定はありません
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {chapelEntries.map(({ day, event }) => (
                    <button
                      key={event.id}
                      type="button"
                      className="cal-row is-clickable"
                      onClick={() => {
                        setSelectedDate(day.date);
                        if (event.url || event.postback) {
                          onOpenEvent(event);
                        }
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="tag tag-solid">{formatShortDate(day.date)}</span>
                          {event.campus ? <span className="tag">{event.campus}</span> : null}
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.4 }}>{event.title}</div>
                      </div>
                      {event.url || event.postback ? (
                        <ChevronRight size={14} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} />
                      ) : null}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="card" style={{ padding: 14 }}>
              <div className="section-header" style={{ marginBottom: 10 }}>
                <span className="section-title">休日・休暇・主な日程</span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {holidayHighlights.length}件
                </span>
              </div>

              {holidayHighlights.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  特記された休日・行事はありません
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {holidayHighlights.map((day) => {
                    const statusLabel = getDayStatusLabel(day) || '行事';
                    return (
                      <button
                        key={day.date}
                        type="button"
                        className="cal-row is-clickable"
                        onClick={() => setSelectedDate(day.date)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                          <span className="tag">{formatShortDate(day.date)}</span>
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {day.dayLabel || statusLabel}
                          </span>
                        </div>
                        <span className="tag">{statusLabel}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      ) : null}
    </div>
  );
}
