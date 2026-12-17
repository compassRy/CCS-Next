import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import type {
  CourseItem,
  PostbackAction,
  SyllabusData,
  SyllabusSection,
} from '../types';

interface SyllabusSheetProps {
  open: boolean;
  loading: boolean;
  syllabus: SyllabusData | null;
  error: string | null;
  url: string | null;
  fallbackCourse?: CourseItem | null;
  onClose: () => void;
  onRefresh: () => void;
  onOpenRawReader?: (url: string) => void;
  onOpenLiveLink?: (url?: string | null, postback?: PostbackAction | null) => void;
}

type SyllabusTab = 'all' | 'overview' | 'evaluation' | 'schedule' | 'info';

const WEIGHT_SHADES = [
  'var(--ink)',
  'var(--ink-secondary)',
  'var(--ink-muted)',
  'var(--ink-faint)',
];

function renderTextWithLinks(text: string) {
  const parts = text.split(/(https?:\/\/[^\s<>()「」『』【】]+)/g);
  return parts.map((part, i) => {
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noreferrer"
          style={{
            textDecoration: 'underline',
            textUnderlineOffset: 3,
            wordBreak: 'break-all',
            color: 'var(--ink)',
            fontWeight: 600,
          }}
        >
          {part}
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function formatCreditsLabel(raw: string): string {
  if (!raw) return '';
  return /単位/.test(raw) ? raw : `${raw}単位`;
}

export function SyllabusSheet({
  open,
  loading,
  syllabus,
  error,
  url,
  fallbackCourse,
  onClose,
  onRefresh,
  onOpenRawReader,
  onOpenLiveLink,
}: SyllabusSheetProps) {
  const [tab, setTab] = useState<SyllabusTab>('all');
  const [scheduleQuery, setScheduleQuery] = useState('');

  useEffect(() => {
    if (open) {
      setTab('all');
      setScheduleQuery('');
    }
  }, [open, url]);

  const overviewSections = useMemo<SyllabusSection[]>(
    () => (syllabus?.sections || []).filter((s) => s.group === 'overview' || s.group === 'study'),
    [syllabus]
  );
  const evalSections = useMemo<SyllabusSection[]>(
    () => (syllabus?.sections || []).filter((s) => s.group === 'evaluation'),
    [syllabus]
  );
  const otherSections = useMemo<SyllabusSection[]>(
    () => (syllabus?.sections || []).filter((s) => s.group === 'other'),
    [syllabus]
  );

  const evaluationItems = syllabus?.evaluationItems || [];
  const weightedEvaluationItems = useMemo(
    () => evaluationItems.filter((it) => typeof it.weight === 'number' && it.weight > 0),
    [evaluationItems]
  );
  const totalWeight = useMemo(
    () => weightedEvaluationItems.reduce((sum, it) => sum + (it.weight || 0), 0),
    [weightedEvaluationItems]
  );

  const scheduleItems = syllabus?.scheduleItems || [];
  const filteredScheduleItems = useMemo(() => {
    const q = scheduleQuery.trim().toLowerCase();
    if (!q) return scheduleItems;
    return scheduleItems.filter((item) =>
      `${item.label} ${item.theme} ${item.detail} ${item.prep}`.toLowerCase().includes(q)
    );
  }, [scheduleItems, scheduleQuery]);

  const textbooks = syllabus?.textbooks || [];
  const metaItems = syllabus?.metaItems || [];
  const staffList = syllabus?.staffList || [];
  const extraTables = syllabus?.extraTables || [];

  const displayTitle =
    syllabus?.title && syllabus.title !== 'シラバス'
      ? syllabus.title
      : fallbackCourse?.title || syllabus?.title || 'シラバス';
  const displayCode = syllabus?.courseCode || fallbackCourse?.code || '';
  const displayInstructor = syllabus?.instructor || fallbackCourse?.instructor || '';
  const displayRoom = syllabus?.room || fallbackCourse?.room || '';
  const displayCredits =
    syllabus?.credits || (fallbackCourse && fallbackCourse.credits > 0 ? String(fallbackCourse.credits) : '');
  const activeUrl = syllabus?.url || url || '';

  const tabs: { key: SyllabusTab; label: string; count?: number; visible: boolean }[] = [
    { key: 'all', label: 'すべて', visible: true },
    {
      key: 'overview',
      label: '概要・目標',
      visible: overviewSections.length > 0,
    },
    {
      key: 'evaluation',
      label: '成績評価',
      visible: evaluationItems.length > 0 || evalSections.length > 0,
    },
    {
      key: 'schedule',
      label: '授業計画',
      count: scheduleItems.length,
      visible: scheduleItems.length > 0,
    },
    {
      key: 'info',
      label: '書籍・基本情報',
      visible:
        textbooks.length > 0 ||
        metaItems.length > 0 ||
        otherSections.length > 0 ||
        staffList.length > 0 ||
        extraTables.length > 0,
    },
  ];

  const showEvaluation =
    (tab === 'all' || tab === 'evaluation') &&
    (evaluationItems.length > 0 || evalSections.length > 0);
  const showOverview = (tab === 'all' || tab === 'overview') && overviewSections.length > 0;
  const showSchedule = (tab === 'all' || tab === 'schedule') && scheduleItems.length > 0;
  const showInfo =
    (tab === 'all' || tab === 'info') &&
    (textbooks.length > 0 ||
      metaItems.length > 0 ||
      otherSections.length > 0 ||
      staffList.length > 0 ||
      extraTables.length > 0);

  const hasStructuredContent =
    overviewSections.length > 0 ||
    evalSections.length > 0 ||
    otherSections.length > 0 ||
    evaluationItems.length > 0 ||
    scheduleItems.length > 0 ||
    textbooks.length > 0 ||
    metaItems.length > 0 ||
    extraTables.length > 0;

  return (
    <BottomSheet open={open} onClose={onClose} wide>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <BookOpen size={18} />
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>シラバス</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="icon-btn"
              onClick={onRefresh}
              aria-label="更新"
              title="最新情報を再取得"
              disabled={loading}
            >
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
            </button>
            {activeUrl && (
              <a
                href={activeUrl}
                target="_blank"
                rel="noreferrer"
                className="icon-btn"
                aria-label="公式CCSで開く"
                title="公式CCSで開く"
              >
                <ExternalLink size={15} />
              </a>
            )}
            <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
              <X size={16} />
            </button>
          </div>
        </div>

        {loading && !syllabus ? (
          <div style={{ padding: '40px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <Loader2 size={22} className="spin" />
            <div style={{ textAlign: 'center' }}>
              {fallbackCourse?.title && (
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>
                  {fallbackCourse.title}
                </div>
              )}
              <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                シラバスを読み込み中...
              </span>
            </div>
          </div>
        ) : error && !syllabus ? (
          <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>{error}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={onRefresh}>
                <RefreshCw size={14} />
                <span>再読み込み</span>
              </button>
              {activeUrl && onOpenRawReader && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ flex: 1 }}
                  onClick={() => {
                    onClose();
                    onOpenRawReader(activeUrl);
                  }}
                >
                  <span>原文表示</span>
                </button>
              )}
              {activeUrl && (
                <a href={activeUrl} target="_blank" rel="noreferrer" className="btn-primary" style={{ flex: 1 }}>
                  <span>公式CCSで開く</span>
                  <ExternalLink size={14} />
                </a>
              )}
            </div>
          </div>
        ) : !syllabus ? null : (
          <>
            {/* Hero Summary Card */}
            <div className="hero-card dot-surface-inverted" style={{ padding: '18px 20px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {(syllabus.year || syllabus.term) && (
                  <span className="tag tag-inv mono" style={{ fontSize: 10 }}>
                    {[syllabus.year, syllabus.term].filter(Boolean).join(' · ')}
                  </span>
                )}
                {syllabus.schedule && (
                  <span className="tag tag-inv mono" style={{ fontSize: 10 }}>
                    {syllabus.schedule}
                  </span>
                )}
                {displayCode && (
                  <span className="tag tag-inv mono" style={{ fontSize: 10 }}>
                    {displayCode}
                  </span>
                )}
                {displayCredits && (
                  <span className="tag tag-inv mono" style={{ fontSize: 10 }}>
                    {formatCreditsLabel(displayCredits)}
                  </span>
                )}
                {syllabus.format && (
                  <span className="tag tag-inv" style={{ fontSize: 10 }}>
                    {syllabus.format}
                  </span>
                )}
              </div>

              <h4
                style={{
                  margin: 0,
                  fontSize: 20,
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  lineHeight: 1.35,
                }}
              >
                {displayTitle}
              </h4>

              <div
                style={{
                  marginTop: 12,
                  paddingTop: 10,
                  borderTop: '1px solid var(--inverted-border)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '6px 14px',
                  fontSize: 12,
                  color: 'var(--inverted-muted)',
                }}
              >
                {displayInstructor && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--inverted-ink)', fontWeight: 500 }}>
                    <User size={12} />
                    {displayInstructor}
                  </span>
                )}
                {displayRoom && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <MapPin size={12} />
                    {displayRoom}
                  </span>
                )}
                {syllabus.department && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <GraduationCap size={12} />
                    {syllabus.department}
                  </span>
                )}
                {syllabus.category && <span>{syllabus.category}</span>}
              </div>
            </div>

            {/* Section Filter Pills */}
            {tabs.filter((t) => t.visible).length > 2 && (
              <div className="scroll-row">
                {tabs
                  .filter((t) => t.visible)
                  .map((t) => {
                    const active = tab === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setTab(t.key)}
                        className={`tag ${active ? 'tag-solid' : ''}`}
                        style={{ padding: '7px 13px', fontSize: 12 }}
                      >
                        <span>{t.label}</span>
                        {typeof t.count === 'number' && t.count > 0 && (
                          <span className="mono" style={{ fontSize: 10, opacity: active ? 0.85 : 0.7 }}>
                            {t.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            )}

            {/* Evaluation Breakdown & Criteria */}
            {showEvaluation && (
              <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="section-header" style={{ marginBottom: 0 }}>
                  <span className="section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <CheckCircle2 size={13} />
                    成績評価
                  </span>
                </div>

                {evaluationItems.length > 0 && (
                  <div className="card" style={{ padding: '15px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {weightedEvaluationItems.length > 0 && totalWeight > 0 && (
                      <div
                        style={{
                          height: 10,
                          borderRadius: 999,
                          background: 'var(--bg-muted)',
                          overflow: 'hidden',
                          display: 'flex',
                          gap: 2,
                        }}
                        aria-label="成績評価の配点割合"
                      >
                        {weightedEvaluationItems.map((it, idx) => (
                          <div
                            key={`${it.label}-${idx}`}
                            title={`${it.label}: ${it.weightText}`}
                            style={{
                              width: `${Math.max(4, ((it.weight || 0) / Math.max(100, totalWeight)) * 100)}%`,
                              background: WEIGHT_SHADES[idx % WEIGHT_SHADES.length],
                              borderRadius: 999,
                            }}
                          />
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {evaluationItems.map((it, idx) => (
                        <div
                          key={`${it.label}-${idx}`}
                          style={{
                            display: 'flex',
                            alignItems: 'baseline',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '8px 10px',
                            borderRadius: 12,
                            background: 'var(--bg-subtle)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span
                                style={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: '50%',
                                  background: WEIGHT_SHADES[idx % WEIGHT_SHADES.length],
                                  flexShrink: 0,
                                }}
                              />
                              <span style={{ fontSize: 13, fontWeight: 700 }}>{it.label}</span>
                            </div>
                            {it.detail && (
                              <div
                                style={{
                                  fontSize: 12,
                                  color: 'var(--ink-secondary)',
                                  marginTop: 4,
                                  paddingLeft: 16,
                                  lineHeight: 1.55,
                                  whiteSpace: 'pre-wrap',
                                }}
                              >
                                {it.detail}
                              </div>
                            )}
                          </div>
                          {it.weightText && (
                            <span className="mono" style={{ fontSize: 13.5, fontWeight: 700, flexShrink: 0 }}>
                              {it.weightText}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {evalSections.map((sec) => (
                  <div key={sec.id} className="card" style={{ padding: '15px 16px' }}>
                    <div className="section-title" style={{ marginBottom: 8 }}>
                      {sec.title}
                    </div>
                    <div
                      style={{
                        fontSize: 13.5,
                        lineHeight: 1.78,
                        color: 'var(--ink)',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      {renderTextWithLinks(sec.body)}
                    </div>
                  </div>
                ))}
              </section>
            )}

            {/* Overview, Goals & Pre/Post Study */}
            {showOverview && (
              <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="section-header" style={{ marginBottom: 0 }}>
                  <span className="section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Sparkles size={13} />
                    概要・到達目標
                  </span>
                </div>

                {overviewSections.map((sec) => (
                  <div key={sec.id} className="card" style={{ padding: '15px 16px' }}>
                    <div className="section-title" style={{ marginBottom: 8 }}>
                      {sec.title}
                    </div>
                    <div
                      style={{
                        fontSize: 13.5,
                        lineHeight: 1.78,
                        color: 'var(--ink)',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      {renderTextWithLinks(sec.body)}
                    </div>
                  </div>
                ))}
              </section>
            )}

            {/* Weekly Schedule */}
            {showSchedule && (
              <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="section-header" style={{ marginBottom: 0 }}>
                  <span className="section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Calendar size={13} />
                    授業計画（全{scheduleItems.length}回）
                  </span>
                </div>

                {scheduleItems.length >= 6 && (
                  <div className="input-wrap">
                    <Search
                      size={14}
                      color="var(--ink-muted)"
                      style={{ position: 'absolute', left: 13, pointerEvents: 'none' }}
                    />
                    <input
                      type="text"
                      value={scheduleQuery}
                      onChange={(e) => setScheduleQuery(e.target.value)}
                      placeholder="回・テーマ・課題キーワードで絞り込み..."
                      className="input-field"
                      style={{ height: 40, paddingLeft: 36, paddingRight: 34, fontSize: 13 }}
                    />
                    {scheduleQuery && (
                      <button
                        type="button"
                        onClick={() => setScheduleQuery('')}
                        className="input-icon-right"
                        style={{ right: 6, width: 28, height: 28 }}
                        aria-label="検索をクリア"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                )}

                <div className="card" style={{ padding: '4px 0' }}>
                  {filteredScheduleItems.length > 0 ? (
                    filteredScheduleItems.map((item, idx) => (
                      <div key={`${item.index}-${item.label}`}>
                        <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                            <span
                              className="tag mono"
                              style={{
                                fontSize: 10.5,
                                padding: '2px 8px',
                                flexShrink: 0,
                                marginTop: 2,
                              }}
                            >
                              {item.label}
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.5, color: 'var(--ink)' }}>
                                {item.theme}
                              </div>
                              {item.detail && (
                                <div
                                  style={{
                                    fontSize: 12.5,
                                    lineHeight: 1.65,
                                    color: 'var(--ink-secondary)',
                                    marginTop: 4,
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word',
                                  }}
                                >
                                  {renderTextWithLinks(item.detail)}
                                </div>
                              )}
                              {item.prep && (
                                <div
                                  style={{
                                    marginTop: 6,
                                    padding: '6px 10px',
                                    borderRadius: 10,
                                    background: 'var(--bg-subtle)',
                                    border: '1px solid var(--border)',
                                    fontSize: 11.5,
                                    lineHeight: 1.55,
                                    color: 'var(--ink-secondary)',
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word',
                                  }}
                                >
                                  <span style={{ fontWeight: 700, color: 'var(--ink)', marginRight: 6 }}>
                                    事前・事後:
                                  </span>
                                  {item.prep}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        {idx < filteredScheduleItems.length - 1 && (
                          <div className="hairline" style={{ margin: '0 16px', width: 'auto' }} />
                        )}
                      </div>
                    ))
                  ) : (
                    <div style={{ padding: '22px 16px', textAlign: 'center', fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      「{scheduleQuery}」に一致する授業計画はありません。
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Textbooks, Metadata, Other Sections & Staff */}
            {showInfo && (
              <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {textbooks.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="section-header" style={{ marginBottom: 0 }}>
                      <span className="section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <GraduationCap size={13} />
                        教科書・参考書
                      </span>
                    </div>
                    <div className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {textbooks.map((tb, idx) => (
                        <div key={`${tb.category}-${idx}`} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span className="tag" style={{ alignSelf: 'flex-start', fontSize: 10, padding: '2px 7px' }}>
                            {tb.category}
                          </span>
                          <div
                            style={{
                              fontSize: 13,
                              lineHeight: 1.6,
                              color: 'var(--ink)',
                              whiteSpace: 'pre-wrap',
                              wordBreak: 'break-word',
                            }}
                          >
                            {renderTextWithLinks(tb.title)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {otherSections.map((sec) => (
                  <div key={sec.id} className="card" style={{ padding: '15px 16px' }}>
                    <div className="section-title" style={{ marginBottom: 8 }}>
                      {sec.title}
                    </div>
                    <div
                      style={{
                        fontSize: 13.5,
                        lineHeight: 1.78,
                        color: 'var(--ink)',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      {renderTextWithLinks(sec.body)}
                    </div>
                  </div>
                ))}

                {metaItems.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="section-header" style={{ marginBottom: 0 }}>
                      <span className="section-title">基本情報</span>
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                        gap: 8,
                      }}
                    >
                      {metaItems.map((m, idx) => (
                        <div
                          key={`${m.label}-${idx}`}
                          style={{
                            padding: '10px 12px',
                            borderRadius: 14,
                            background: 'var(--bg-subtle)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--ink-muted)' }}>
                            {m.label}
                          </div>
                          <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 3, lineHeight: 1.45 }}>
                            {m.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {staffList.some((st) => st.profileUrl) && onOpenLiveLink && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="section-header" style={{ marginBottom: 0 }}>
                      <span className="section-title">担当教員プロフィール</span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {staffList
                        .filter((st) => Boolean(st.profileUrl))
                        .map((st, idx) => (
                          <button
                            key={`${st.name}-${idx}`}
                            type="button"
                            onClick={() => onOpenLiveLink(st.profileUrl, null)}
                            className="tag"
                            style={{ padding: '7px 12px', fontSize: 12 }}
                          >
                            <User size={12} />
                            <span>{st.name}</span>
                            <ExternalLink size={11} />
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                {extraTables.map((tbl, ti) => (
                  <div key={ti} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {tbl.title && <div className="section-title">{tbl.title}</div>}
                    <div className="reader-table-wrap">
                      <table className="reader-table">
                        <tbody>
                          {tbl.rows.map((row, ri) => (
                            <tr key={ri}>
                              {row.map((cell, ci) => {
                                const CellTag = cell.isHeader ? 'th' : 'td';
                                return (
                                  <CellTag key={ci} style={{ whiteSpace: 'pre-wrap' }}>
                                    {cell.url && onOpenLiveLink ? (
                                      <button
                                        type="button"
                                        onClick={() => onOpenLiveLink(cell.url, cell.postback)}
                                        style={{ textDecoration: 'underline', textAlign: 'left', fontWeight: 600 }}
                                      >
                                        {cell.text || '開く'}
                                      </button>
                                    ) : (
                                      cell.text
                                    )}
                                  </CellTag>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {!hasStructuredContent && (
              <div className="card" style={{ padding: 18, textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)' }}>
                表示できるシラバス項目が取得できませんでした。下の「原文表示」または「公式CCSで開く」をお試しください。
              </div>
            )}

            {/* Footer actions */}
            {activeUrl && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 2, flexWrap: 'wrap' }}>
                {onOpenRawReader && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ width: 'auto', padding: '9px 14px', fontSize: 12.5 }}
                    onClick={() => {
                      onClose();
                      onOpenRawReader(activeUrl);
                    }}
                  >
                    <span>原文表示</span>
                  </button>
                )}
                <a
                  href={activeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary"
                  style={{ width: 'auto', padding: '9px 14px', fontSize: 12.5 }}
                >
                  <span>公式CCSで開く</span>
                  <ExternalLink size={13} />
                </a>
              </div>
            )}
          </>
        )}
      </div>
    </BottomSheet>
  );
}
