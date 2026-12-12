import { ArrowLeft, ExternalLink, FileText, Loader2, Paperclip, X } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import type { CleanDocument, CourseItem, DayKey, NoticeItem, PostbackAction } from '../types';

const DAY_LABELS: Record<DayKey, string> = {
  mon: '月曜',
  tue: '火曜',
  wed: '水曜',
  thu: '木曜',
  fri: '金曜',
  sat: '土曜',
  sun: '日曜',
};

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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {DAY_LABELS[course.day]} {course.period}限（{course.startTime}–{course.endTime}）
              </div>
              <h3 style={{ margin: '3px 0 0', fontSize: 19, fontWeight: 700, lineHeight: 1.35 }}>
                {course.title}
              </h3>
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
              <X size={17} />
            </button>
          </div>

          {course.statusNote && (
            <div
              className={course.status === 'cancelled' ? 'badge-danger' : 'badge-warn'}
              style={{
                padding: '8px 12px',
                borderRadius: 8,
                fontSize: 12.5,
                whiteSpace: 'normal',
              }}
            >
              {course.statusNote}
            </div>
          )}

          <div className="hairline" />

          <dl style={{ margin: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', fontSize: 13.5 }}>
              <dt style={{ color: 'var(--ink-muted)' }}>教室</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{course.room}</dd>
            </div>
            <div className="hairline" />
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', fontSize: 13.5 }}>
              <dt style={{ color: 'var(--ink-muted)' }}>担当教員</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{course.instructor}</dd>
            </div>
            {course.credits > 0 && (
              <>
                <div className="hairline" />
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', fontSize: 13.5 }}>
                  <dt style={{ color: 'var(--ink-muted)' }}>単位</dt>
                  <dd className="tabular" style={{ margin: 0, fontWeight: 600 }}>{course.credits}単位</dd>
                </div>
              </>
            )}
            {course.totalSessions > 0 && (
              <>
                <div className="hairline" />
                <div style={{ padding: '10px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
                    <dt style={{ color: 'var(--ink-muted)' }}>出席状況</dt>
                    <dd className="tabular" style={{ margin: 0, fontWeight: 600 }}>
                      {course.attendedCount}/{course.totalSessions}回（{course.attendanceRate}%）
                    </dd>
                  </div>
                  <div style={{ height: 4, borderRadius: 99, background: 'var(--bg-muted)', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${course.attendanceRate}%`,
                        background: 'var(--accent)',
                        borderRadius: 99,
                      }}
                    />
                  </div>
                </div>
              </>
            )}
          </dl>

          {course.syllabusSummary && (
            <>
              <div className="hairline" />
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-muted)', marginBottom: 4 }}>
                  授業概要
                </div>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.65 }}>
                  {course.syllabusSummary}
                </p>
              </div>
            </>
          )}

          {course.materials.length > 0 && (
            <>
              <div className="hairline" />
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-muted)', marginBottom: 6 }}>
                  配布資料
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {course.materials.map((mat) => (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => onNotify(`「${mat.title}」はログイン後にダウンロードできます`)}
                      className="list-row list-row-interactive"
                      style={{ padding: '9px 4px', borderRadius: 8 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <FileText size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                        <span
                          style={{
                            fontSize: 13,
                            fontWeight: 500,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {mat.title}
                        </span>
                      </div>
                      <span className="tabular" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                        {mat.date}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {(course.url || course.postback) && onOpenLive && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onClose();
                onOpenLive(course.url, course.postback);
              }}
            >
              <span>CCS2で授業ページを開く</span>
              <ExternalLink size={15} />
            </button>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

export function NoticeDetailSheet({
  notice,
  onClose,
  onOpenLive,
}: {
  notice: NoticeItem | null;
  onClose: () => void;
  onOpenLive: (url?: string | null, postback?: PostbackAction | null) => void;
}) {
  return (
    <BottomSheet open={Boolean(notice)} onClose={onClose}>
      {notice && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, fontSize: 12, color: 'var(--ink-muted)' }}>
                <span className="tabular">{notice.date}</span>
                <span>{notice.sender}</span>
              </div>
              <h3 style={{ margin: 0, fontSize: 17.5, fontWeight: 700, lineHeight: 1.4 }}>{notice.title}</h3>
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
              <X size={17} />
            </button>
          </div>

          <div className="hairline" />

          <div
            style={{
              fontSize: 13.5,
              lineHeight: 1.75,
              color: 'var(--ink-secondary)',
              whiteSpace: 'pre-line',
            }}
          >
            {notice.body || notice.summary}
          </div>

          {notice.attachments && notice.attachments.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-muted)' }}>添付ファイル</div>
              {notice.attachments.map((file) => (
                <div
                  key={file}
                  style={{
                    padding: '8px 0',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    fontWeight: 500,
                  }}
                >
                  <Paperclip size={14} color="var(--ink-muted)" />
                  <span>{file}</span>
                </div>
              ))}
            </div>
          )}

          {(notice.url || notice.postback) && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onClose();
                onOpenLive(notice.url, notice.postback);
              }}
            >
              <span>CCS2で本文を開く</span>
              <ExternalLink size={15} />
            </button>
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
  onNavigate: (url?: string | null, postback?: PostbackAction | null) => void;
}) {
  return (
    <BottomSheet open={open} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            {canGoBack && (
              <button type="button" className="icon-btn" onClick={onBack} aria-label="戻る">
                <ArrowLeft size={17} />
              </button>
            )}
            <div
              style={{
                fontSize: 16,
                fontWeight: 700,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {document?.title || '読み込み中'}
            </div>
          </div>

          <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
            <X size={17} />
          </button>
        </div>

        <div className="hairline" />

        {loading ? (
          <div style={{ padding: '40px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <Loader2 size={20} className="spin" />
            <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
              読み込み中...
            </span>
          </div>
        ) : document ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {document.blocks.map((block, i) =>
              block.type === 'heading' ? (
                <h4 key={i} style={{ margin: '4px 0 0', fontSize: 14.5, fontWeight: 700 }}>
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
                                  onClick={() => onNavigate(cell.url, cell.postback)}
                                  style={{
                                    color: 'var(--accent-ink)',
                                    textDecoration: 'underline',
                                    textAlign: 'left',
                                    fontWeight: 600,
                                  }}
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
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-muted)' }}>ページ内リンク</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {document.actions.slice(0, 24).map((act, idx) => (
                    <button
                      key={`${act.label}-${idx}`}
                      type="button"
                      onClick={() => onNavigate(act.url, act.postback)}
                      className="badge-neutral"
                      style={{ padding: '6px 10px', fontSize: 12.5 }}
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{ padding: '24px 0', fontSize: 13, color: 'var(--ink-muted)', textAlign: 'center' }}>
            表示できる内容がありません。
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
