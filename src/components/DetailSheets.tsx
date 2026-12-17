import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  MapPin,
  Paperclip,
  User,
  X,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import type { CleanDocument, CourseItem, NoticeDetailData, NoticeItem, PostbackAction } from '../types';

function renderNoticeBodyWithLinks(text: string) {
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

export function CourseDetailSheet({
  course,
  onClose,
  onNotify,
  onOpenLive,
}: {
  course: CourseItem | null;
  onClose: () => void;
  onNotify: (msg: string) => void;
  onOpenLive?: (url?: string | null, postback?: PostbackAction | null) => void;
}) {
  return (
    <BottomSheet open={Boolean(course)} onClose={onClose}>
      {course && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                {course.code} · {course.period}限 ({course.startTime}–{course.endTime})
              </div>
              <h3 style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
                {course.title}
              </h3>
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
              <X size={16} />
            </button>
          </div>

          {course.statusNote && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 14,
                background: 'var(--inverted-bg)',
                color: 'var(--inverted-ink)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {course.statusNote}
            </div>
          )}

          {/* Meta Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 8,
            }}
          >
            <div className="card" style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: 10, color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <MapPin size={11} /> 教室
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>
                {course.campus} {course.room}
              </div>
            </div>

            <div className="card" style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: 10, color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <User size={11} /> 担当教員
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>{course.instructor}</div>
            </div>
          </div>

          {/* Attendance */}
          {course.totalSessions > 0 && (
            <div className="card" style={{ padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 8 }}>
                <span style={{ fontWeight: 600 }}>出席状況</span>
                <span className="mono">
                  {course.attendedCount}/{course.totalSessions}回 ({course.attendanceRate}%)
                </span>
              </div>
              <div style={{ height: 6, borderRadius: 99, background: 'var(--bg-muted)', overflow: 'hidden' }}>
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${course.attendanceRate}%` }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  style={{ height: '100%', background: 'var(--ink)', borderRadius: 99 }}
                />
              </div>
            </div>
          )}

          {/* Syllabus Summary */}
          {course.syllabusSummary && (
            <div>
              <div className="section-title" style={{ marginBottom: 6 }}>
                シラバス概要
              </div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.65 }}>
                {course.syllabusSummary}
              </p>
            </div>
          )}

          {(course.url || course.postback) && onOpenLive && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              className="btn-primary"
              onClick={() => {
                onClose();
                onOpenLive(course.url, course.postback);
              }}
            >
              <span>CCS でこの授業ページを開く</span>
              <ExternalLink size={15} />
            </motion.button>
          )}

          {/* Materials */}
          {course.materials.length > 0 && (
            <div>
              <div className="section-title" style={{ marginBottom: 8 }}>
                配布資料
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {course.materials.map((mat) => (
                  <motion.button
                    key={mat.id}
                    type="button"
                    whileTap={{ scale: 0.985 }}
                    onClick={() => onNotify(`「${mat.title}」はCCSログイン後にダウンロードできます`)}
                    className="card card-interactive"
                    style={{
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      width: '100%',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <FileText size={15} style={{ flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {mat.title}
                        </div>
                        <div className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>
                          {mat.type} · {mat.date}
                        </div>
                      </div>
                    </div>
                    <ExternalLink size={14} color="var(--ink-muted)" />
                  </motion.button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

export function NoticeDetailSheet({
  notice,
  detail,
  loading,
  error,
  isLive,
  onClose,
  onOpenLive,
}: {
  notice: NoticeItem | null;
  detail?: NoticeDetailData | null;
  loading?: boolean;
  error?: string | null;
  isLive?: boolean;
  onClose: () => void;
  onOpenLive: (url?: string | null, postback?: PostbackAction | null) => void;
}) {
  const attachments = detail?.attachments || [];
  const fallbackAttachments =
    attachments.length === 0 && notice?.attachments ? notice.attachments : [];
  const attachmentCount = attachments.length || fallbackAttachments.length;
  const links = detail?.links || [];
  const displayTitle = detail?.title || notice?.title || '';
  const displayDate = detail?.date || notice?.date || '';
  const displaySender = detail?.sender || notice?.sender || '';
  const displayBody = detail?.body || notice?.body || notice?.summary || '';
  const isImportant = detail?.important || notice?.category === 'important';

  return (
    <BottomSheet open={Boolean(notice)} onClose={onClose} wide>
      {notice && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                {isImportant && (
                  <span className="tag tag-solid" style={{ fontSize: 10, padding: '2px 8px' }}>
                    重要
                  </span>
                )}
                {detail?.categories.map((cat) => (
                  <span key={cat} className="tag" style={{ fontSize: 10, padding: '2px 8px' }}>
                    {cat}
                  </span>
                ))}
                <span className="tag mono" style={{ fontSize: 10 }}>
                  <Clock size={10} />
                  {displayDate}
                </span>
                {displaySender && (
                  <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{displaySender}</span>
                )}
                {detail?.endDate && (
                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                    〜{detail.endDate}
                  </span>
                )}
              </div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, lineHeight: 1.4 }}>{displayTitle}</h3>
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
              <X size={16} />
            </button>
          </div>

          <div className="hairline" />

          {loading && !detail ? (
            <div style={{ padding: '28px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <Loader2 size={20} className="spin" />
              <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                お知らせ本文を読み込み中...
              </span>
            </div>
          ) : (
            <div
              style={{
                fontSize: 13.5,
                lineHeight: 1.8,
                color: 'var(--ink)',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {displayBody ? renderNoticeBodyWithLinks(displayBody) : '本文はありません。'}
            </div>
          )}

          {error && !detail && (
            <div
              className="card"
              style={{
                padding: '10px 14px',
                fontSize: 12,
                color: 'var(--ink-secondary)',
              }}
            >
              詳細の取得に失敗しました（{error}）
            </div>
          )}

          {attachmentCount > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="section-header" style={{ marginBottom: 0 }}>
                <span className="section-title">添付資料</span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {attachmentCount}件
                </span>
              </div>

              <div className="home-group-card">
                {attachments.length > 0
                  ? attachments.map((att, idx) => {
                      const href = isLive
                        ? `/api/portal/download?url=${encodeURIComponent(att.url)}`
                        : att.url;
                      return (
                        <div key={att.url}>
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className="home-row"
                            style={{ padding: '12px 14px', alignItems: 'center' }}
                          >
                            <div
                              style={{
                                width: 34,
                                height: 34,
                                borderRadius: 10,
                                background: 'var(--bg-muted)',
                                display: 'grid',
                                placeItems: 'center',
                                flexShrink: 0,
                              }}
                            >
                              <Paperclip size={15} />
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 600,
                                  lineHeight: 1.45,
                                  wordBreak: 'break-word',
                                }}
                              >
                                {att.name}
                              </div>
                              {att.size && (
                                <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                                  {att.size}
                                </div>
                              )}
                            </div>
                            <Download size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                          </a>
                          {idx < attachments.length - 1 && (
                            <div className="hairline" style={{ margin: '0 14px', width: 'auto' }} />
                          )}
                        </div>
                      );
                    })
                  : fallbackAttachments.map((file, idx) => (
                      <div key={file}>
                        <div className="home-row" style={{ padding: '12px 14px', cursor: 'default' }}>
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 10,
                              background: 'var(--bg-muted)',
                              display: 'grid',
                              placeItems: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <Paperclip size={15} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, lineHeight: 1.45, wordBreak: 'break-word' }}>
                            {file}
                          </div>
                        </div>
                        {idx < fallbackAttachments.length - 1 && (
                          <div className="hairline" style={{ margin: '0 14px', width: 'auto' }} />
                        )}
                      </div>
                    ))}
              </div>
            </div>
          )}

          {links.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="section-header" style={{ marginBottom: 0 }}>
                <span className="section-title">関連リンク</span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {links.length}件
                </span>
              </div>
              <div className="home-group-card">
                {links.map((lk, idx) => (
                  <div key={lk.url}>
                    <a
                      href={lk.url}
                      target="_blank"
                      rel="noreferrer"
                      className="home-row"
                      style={{ padding: '12px 14px', alignItems: 'center' }}
                    >
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 10,
                          background: 'var(--bg-muted)',
                          display: 'grid',
                          placeItems: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Link2 size={15} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, lineHeight: 1.45, wordBreak: 'break-word' }}>
                        {lk.label}
                      </div>
                      <ExternalLink size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                    </a>
                    {idx < links.length - 1 && (
                      <div className="hairline" style={{ margin: '0 14px', width: 'auto' }} />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {notice.url && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 2 }}>
              <a
                href={notice.url}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary"
                style={{ width: 'auto', padding: '9px 14px', fontSize: 12.5 }}
              >
                <span>公式CCSで開く</span>
                <ExternalLink size={13} />
              </a>
              <button
                type="button"
                className="btn-secondary"
                style={{ width: 'auto', padding: '9px 14px', fontSize: 12.5 }}
                onClick={() => {
                  onClose();
                  onOpenLive(notice.url, notice.postback);
                }}
              >
                <span>原文表示</span>
              </button>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

export function LiveReaderSheet({
  open,
  loading,
  document,
  canGoBack,
  onBack,
  onClose,
  onNavigate,
}: {
  open: boolean;
  loading: boolean;
  document: CleanDocument | null;
  canGoBack: boolean;
  onBack: () => void;
  onClose: () => void;
  onNavigate: (url?: string | null, postback?: PostbackAction | null, options?: { label?: string }) => void;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} wide>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            {canGoBack && (
              <button type="button" className="icon-btn" onClick={onBack} aria-label="戻る">
                <ArrowLeft size={16} />
              </button>
            )}
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {document?.title || '読み込み中...'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {document?.url && (
              <a
                href={document.url}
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

        <div className="hairline" />

        {loading ? (
          <div style={{ padding: '44px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <Loader2 size={22} className="spin" />
            <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              CCSからページを取得中...
            </span>
          </div>
        ) : document ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {document.blocks.map((block, i) =>
              block.type === 'heading' ? (
                <h4 key={i} style={{ margin: '4px 0 0', fontSize: 15, fontWeight: 700 }}>
                  {block.text}
                </h4>
              ) : (
                <p key={i} style={{ margin: 0, fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.7 }}>
                  {block.text}
                </p>
              )
            )}

            {document.tables.map((tbl, ti) => (
              <div key={ti} className="reader-table-wrap">
                <table className="reader-table">
                  <tbody>
                    {tbl.rows.map((row, ri) => (
                      <tr key={ri}>
                        {row.map((cell, ci) => {
                          const CellTag = cell.isHeader ? 'th' : 'td';
                          return (
                            <CellTag key={ci}>
                              {cell.url || cell.postback ? (
                                <button
                                  type="button"
                                  onClick={() => onNavigate(cell.url, cell.postback, { label: cell.text })}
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
            ))}

            {document.actions.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                <div className="section-title">ページ内リンク・操作</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {document.actions.slice(0, 24).map((act, idx) => (
                    <motion.button
                      key={`${act.label}-${idx}`}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => onNavigate(act.url, act.postback, { label: act.label })}
                      className="tag"
                      style={{ padding: '7px 12px', fontSize: 12 }}
                    >
                      {act.label}
                    </motion.button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{ padding: '24px 0', fontSize: 13, color: 'var(--ink-muted)', textAlign: 'center' }}>
            表示できるコンテンツがありません。
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
