import { useMemo, useState } from 'react';
import { AlertTriangle, Award, ExternalLink, Loader2, RefreshCw, X } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import type { CreditsGradesData } from '../types';

interface CreditsSheetProps {
  open: boolean;
  loading: boolean;
  data: CreditsGradesData | null;
  error: string | null;
  onClose: () => void;
  onRefresh: () => void;
}

type CreditsTab = 'categories' | 'records' | 'required';
type RecordFilter = 'all' | 'in_progress' | 'earned';

function isWarningGrade(grade?: string): boolean {
  return /警告/.test(grade || '');
}

function isInProgressGrade(grade?: string): boolean {
  const g = (grade || '').trim();
  return !g || /履修中|継続|警告|未定|未評価|^[-ー―]$/.test(g);
}

function isFailedGrade(grade?: string): boolean {
  return /欠席|失格|不可|否|Ｄ|D|Ｆ|F/i.test(grade || '');
}

export function CreditsSheet({
  open,
  loading,
  data,
  error,
  onClose,
  onRefresh,
}: CreditsSheetProps) {
  const [tab, setTab] = useState<CreditsTab>('categories');
  const [recordFilter, setRecordFilter] = useState<RecordFilter>('all');

  const totalCat = useMemo(
    () => data?.categories.find((c) => c.isTotal) || null,
    [data]
  );

  const filteredRecords = useMemo(() => {
    if (!data?.records) return [];
    if (recordFilter === 'in_progress') {
      return data.records.filter((r) => isInProgressGrade(r.grade));
    }
    if (recordFilter === 'earned') {
      return data.records.filter(
        (r) => Boolean(r.grade) && !isInProgressGrade(r.grade) && !isFailedGrade(r.grade)
      );
    }
    return data.records;
  }, [data, recordFilter]);

  return (
    <BottomSheet open={open} onClose={onClose} wide>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <Award size={18} />
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>単位・成績情報</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button type="button" className="icon-btn" onClick={onRefresh} aria-label="更新" disabled={loading}>
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
            </button>
            {data?.url && (
              <a
                href={data.url}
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

        {loading && !data ? (
          <div style={{ padding: '40px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <Loader2 size={22} className="spin" />
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              単位・成績データを読み込み中...
            </span>
          </div>
        ) : error ? (
          <div className="card" style={{ padding: '14px 16px', fontSize: 13, color: 'var(--ink-secondary)' }}>
            {error}
          </div>
        ) : !data ? null : (
          <>
            {/* Summary Metrics */}
            <div className="hero-card dot-surface-inverted" style={{ padding: '18px 20px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))',
                  gap: 14,
                }}
              >
                <div>
                  <div style={{ fontSize: 11, color: 'var(--inverted-muted)' }}>修得済</div>
                  <div className="mono" style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>
                    {totalCat ? totalCat.earned : '-'}
                    <span style={{ fontSize: 12, fontWeight: 600, marginLeft: 3 }}>
                      / {totalCat?.required ?? 124}
                    </span>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--inverted-muted)' }}>履修中</div>
                  <div className="mono" style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>
                    {totalCat ? totalCat.inProgress : '-'}
                    <span style={{ fontSize: 12, fontWeight: 600, marginLeft: 3 }}>単位</span>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--inverted-muted)' }}>不足単位</div>
                  <div className="mono" style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>
                    {totalCat ? totalCat.shortage : '-'}
                    <span style={{ fontSize: 12, fontWeight: 600, marginLeft: 3 }}>単位</span>
                  </div>
                </div>
                {data.gpaTotal && (
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--inverted-muted)' }}>通算 GPA</div>
                    <div className="mono" style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>
                      {data.gpaTotal.gpa || '-'}
                    </div>
                  </div>
                )}
              </div>

              {data.gpaTotal && (
                <div
                  style={{
                    marginTop: 14,
                    paddingTop: 12,
                    borderTop: '1px solid var(--inverted-border)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    fontSize: 11.5,
                    color: 'var(--inverted-muted)',
                  }}
                >
                  <div className="mono" style={{ display: 'flex', gap: 10 }}>
                    <span>S:{data.gpaTotal.s}</span>
                    <span>A:{data.gpaTotal.a}</span>
                    <span>B:{data.gpaTotal.b}</span>
                    <span>C:{data.gpaTotal.c}</span>
                    <span>D:{data.gpaTotal.d}</span>
                  </div>
                  {data.remainingText && <span>{data.remainingText}</span>}
                </div>
              )}
            </div>

            {/* Tabs */}
            <div className="segmented" style={{ width: '100%' }}>
              {(
                [
                  { key: 'categories', label: '分野別単位' },
                  { key: 'records', label: `成績一覧 (${data.records.length})` },
                  { key: 'required', label: `未修得必修 (${data.unacquiredRequired.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`segmented-btn ${tab === t.key ? 'active' : ''}`}
                  style={{
                    flex: 1,
                    fontSize: 12.5,
                    padding: '8px 6px',
                    background: tab === t.key ? 'var(--inverted-bg)' : undefined,
                    color: tab === t.key ? 'var(--inverted-ink)' : undefined,
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab 1: Categories */}
            {tab === 'categories' && (
              <div className="home-group-card">
                {data.categories
                  .filter((c) => !c.isTotal)
                  .map((cat, idx, arr) => {
                    const req = cat.required ?? 0;
                    const earnedPct = req > 0 ? Math.min(100, (cat.earned / req) * 100) : 100;
                    const totalPct = req > 0 ? Math.min(100, ((cat.earned + cat.inProgress) / req) * 100) : 100;
                    return (
                      <div key={cat.name}>
                        <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <span style={{ fontSize: 13.5, fontWeight: 700 }}>{cat.name}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                              <span className="mono" style={{ fontSize: 12.5, fontWeight: 700 }}>
                                {cat.earned}
                                {cat.inProgress > 0 && (
                                  <span style={{ color: 'var(--ink-muted)', fontWeight: 500 }}>
                                    +{cat.inProgress}
                                  </span>
                                )}
                                {req > 0 ? ` / ${req}` : '単位'}
                              </span>
                              {cat.shortage > 0 ? (
                                <span
                                  className="tag mono"
                                  style={{ fontSize: 10.5, padding: '2px 7px', fontWeight: 700 }}
                                >
                                  あと{cat.shortage}
                                </span>
                              ) : (
                                <span
                                  className="tag tag-solid"
                                  style={{ fontSize: 10, padding: '2px 7px' }}
                                >
                                  充足
                                </span>
                              )}
                            </div>
                          </div>

                          {req > 0 && (
                            <div
                              style={{
                                position: 'relative',
                                height: 7,
                                borderRadius: 999,
                                background: 'var(--bg-muted)',
                                overflow: 'hidden',
                              }}
                            >
                              <div
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  width: `${totalPct}%`,
                                  background: 'var(--ink-faint)',
                                  borderRadius: 999,
                                }}
                              />
                              <div
                                style={{
                                  position: 'relative',
                                  height: '100%',
                                  width: `${earnedPct}%`,
                                  background: 'var(--inverted-bg)',
                                  borderRadius: 999,
                                }}
                              />
                            </div>
                          )}
                        </div>
                        {idx < arr.length - 1 && (
                          <div className="hairline" style={{ margin: '0 16px', width: 'auto' }} />
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Tab 2: Grade Records */}
            {tab === 'records' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(
                    [
                      { key: 'all', label: 'すべて' },
                      { key: 'in_progress', label: '履修中' },
                      { key: 'earned', label: '修得済' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setRecordFilter(f.key)}
                      className={`tag ${recordFilter === f.key ? 'tag-solid' : ''}`}
                      style={{ padding: '5px 11px', fontSize: 11.5 }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="home-group-card">
                  {filteredRecords.map((rec, idx) => {
                    const isWarning = isWarningGrade(rec.grade);
                    const isInProgress = isInProgressGrade(rec.grade);
                    const isEarned = Boolean(rec.grade) && !isInProgress && !isFailedGrade(rec.grade);
                    return (
                      <div key={rec.id}>
                        <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.4 }}>{rec.title}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 3 }}>
                              {[rec.term, `${rec.credits}単位`, rec.instructor, rec.attendance ? `出席 ${rec.attendance}` : '']
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </div>
                          {isWarning ? (
                            <span
                              className="status-pill is-cancel"
                              style={{
                                fontSize: 11.5,
                                padding: '3px 10px',
                                fontWeight: 700,
                                flexShrink: 0,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                            >
                              <AlertTriangle size={11} />
                              {rec.grade}
                            </span>
                          ) : (
                            <span
                              className={`tag mono ${isEarned ? 'tag-solid' : ''}`}
                              style={{ fontSize: 11.5, padding: '3px 10px', fontWeight: 700, flexShrink: 0 }}
                            >
                              {rec.grade}
                            </span>
                          )}
                        </div>
                        {idx < filteredRecords.length - 1 && (
                          <div className="hairline" style={{ margin: '0 16px', width: 'auto' }} />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tab 3: Unacquired Required */}
            {tab === 'required' && (
              data.unacquiredRequired.length === 0 ? (
                <div className="card" style={{ padding: '24px 16px', textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)' }}>
                  未修得の必修科目はありません。
                </div>
              ) : (
                <div className="home-group-card">
                  {data.unacquiredRequired.map((u, idx) => (
                    <div key={`${u.title}-${idx}`}>
                      <div style={{ padding: '13px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 14, fontWeight: 600 }}>{u.title}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                            {u.category}
                            {u.year ? ` · ${u.year}年次` : ''}
                          </div>
                        </div>
                        {u.credits !== null && (
                          <span className="tag mono" style={{ fontSize: 11.5, padding: '3px 9px', flexShrink: 0 }}>
                            {u.credits}単位
                          </span>
                        )}
                      </div>
                      {idx < data.unacquiredRequired.length - 1 && (
                        <div className="hairline" style={{ margin: '0 16px', width: 'auto' }} />
                      )}
                    </div>
                  ))}
                </div>
              )
            )}
          </>
        )}
      </div>
    </BottomSheet>
  );
}
