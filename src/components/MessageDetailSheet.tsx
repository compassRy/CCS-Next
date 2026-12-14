import { Fragment } from 'react';
import { motion } from 'framer-motion';
import {
  Clock,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  Paperclip,
  RefreshCw,
  Reply,
  User,
  X,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { isDirectCcsSubmissionUrl } from '../utils/ccsLinks';
import type { CcsMessageDetail, CcsMessageItem, PostbackAction } from '../types';

export interface MessageDetailContentProps {
  loading: boolean;
  detail: CcsMessageDetail | null;
  preview: CcsMessageItem | null;
  error: string | null;
  isLive: boolean;
  showClose?: boolean;
  onClose: () => void;
  onRetry: () => void;
  onNotify: (msg: string) => void;
  onOpenLiveLink: (url?: string | null, postback?: PostbackAction | null) => void;
}

interface MessageDetailSheetProps extends Omit<MessageDetailContentProps, 'showClose'> {
  open: boolean;
}

function renderTextWithLinks(text: string) {
  const urlRegex = /(https?:\/\/[^\s<>()「」『』【】]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, idx) => {
    if (part.startsWith('http://') || part.startsWith('https://')) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noreferrer"
          style={{
            color: 'var(--ink)',
            textDecoration: 'underline',
            wordBreak: 'break-all',
          }}
        >
          {part}
        </a>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export function MessageDetailContent({
  loading,
  detail,
  preview,
  error,
  isLive,
  showClose = true,
  onClose,
  onRetry,
  onNotify,
  onOpenLiveLink,
}: MessageDetailContentProps) {
  const courseOrCat = detail?.courseName || preview?.courseName || preview?.category || 'CCSメッセージ';
  const dateLabel = detail?.sentAt || preview?.date || '';
  const subject = detail?.subject || preview?.subject || 'メッセージ';
  const sender = detail?.sender || preview?.sender || '';
  const deadline = detail?.deadline || preview?.deadline || '';
  const status = detail?.status || preview?.statusText || '';
  const sourceUrl = detail?.sourceUrl || preview?.url || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Meta + Actions */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <span className="tag" style={{ fontSize: 10, padding: '2px 8px' }}>
              {courseOrCat}
            </span>
            {dateLabel && (
              <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                {dateLabel}
              </span>
            )}
            {status && (
              <span className="tag" style={{ fontSize: 10, padding: '2px 8px' }}>
                {status}
              </span>
            )}
          </div>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, lineHeight: 1.4, wordBreak: 'break-word' }}>
            {subject}
          </h3>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {sourceUrl && (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="icon-btn"
              aria-label="公式CCSで開く"
              title="公式CCSで開く"
            >
              <ExternalLink size={15} />
            </a>
          )}
          {showClose && (
            <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Sender & Deadline Row */}
      {(sender || deadline) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, fontSize: 12, color: 'var(--ink-secondary)' }}>
          {sender && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <User size={13} color="var(--ink-muted)" />
              <span>{sender}</span>
            </span>
          )}
          {deadline && (
            <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--ink-muted)', fontSize: 11 }}>
              <Clock size={12} />
              <span>掲載期限 {deadline}</span>
            </span>
          )}
        </div>
      )}

      <div className="hairline" />

      {/* Body / Loading / Error */}
      {loading ? (
        <div style={{ padding: '36px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <Loader2 size={22} className="spin" />
          <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
            メッセージを読み込み中...
          </span>
        </div>
      ) : error ? (
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>{error}</div>
          <motion.button type="button" whileTap={{ scale: 0.98 }} className="btn-secondary" onClick={onRetry}>
            <RefreshCw size={14} />
            <span>再読み込み</span>
          </motion.button>
        </div>
      ) : detail ? (
        <>
          <div
            style={{
              fontSize: 13.5,
              lineHeight: 1.85,
              color: 'var(--ink-secondary)',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {detail.body ? renderTextWithLinks(detail.body) : '本文はありません。'}
          </div>

          {/* Attachments */}
          {detail.attachments.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="section-header" style={{ marginBottom: 0 }}>
                <span className="section-title">添付ファイル</span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {detail.attachments.length}件
                </span>
              </div>
              <div className="home-group-card">
                {detail.attachments.map((att, idx) =>
                  isLive && !att.url.startsWith('#') ? (
                    <div key={att.url}>
                      <a
                        href={`/api/portal/download?url=${encodeURIComponent(att.url)}`}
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
                        <span
                          style={{
                            flex: 1,
                            minWidth: 0,
                            fontSize: 13,
                            fontWeight: 600,
                            lineHeight: 1.45,
                            wordBreak: 'break-word',
                          }}
                        >
                          {att.name}
                        </span>
                        <Download size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                      </a>
                      {idx < detail.attachments.length - 1 && (
                        <div className="hairline" style={{ margin: '0 14px', width: 'auto' }} />
                      )}
                    </div>
                  ) : (
                    <div key={att.name}>
                      <button
                        type="button"
                        onClick={() => onNotify(`「${att.name}」はCCSログイン時にダウンロードできます`)}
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
                        <span
                          style={{
                            flex: 1,
                            minWidth: 0,
                            fontSize: 13,
                            fontWeight: 600,
                            lineHeight: 1.45,
                            wordBreak: 'break-word',
                          }}
                        >
                          {att.name}
                        </span>
                        <Download size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                      </button>
                      {idx < detail.attachments.length - 1 && (
                        <div className="hairline" style={{ margin: '0 14px', width: 'auto' }} />
                      )}
                    </div>
                  )
                )}
              </div>
            </div>
          )}

          {/* Related Links */}
          {detail.links.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="section-title">関連リンク</div>
              {detail.links.map((link) =>
                link.isExternal || isDirectCcsSubmissionUrl(link.url, link.label) ? (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="card card-interactive"
                    style={{
                      padding: '11px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <Link2 size={14} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {link.label}
                      </span>
                    </span>
                    <ExternalLink size={14} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  </a>
                ) : (
                  <button
                    key={link.url}
                    type="button"
                    onClick={() => {
                      if (showClose) onClose();
                      onOpenLiveLink(link.url, null);
                    }}
                    className="card card-interactive"
                    style={{
                      padding: '11px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      fontSize: 12,
                      fontWeight: 600,
                      width: '100%',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <Link2 size={14} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {link.label}
                      </span>
                    </span>
                    <ExternalLink size={14} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  </button>
                )
              )}
            </div>
          )}

          {/* Existing Replies */}
          {detail.replies.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="section-title">返信履歴</div>
              {detail.replies.map((rep, idx) => (
                <div key={idx} className="card" style={{ padding: '12px 14px', background: 'var(--bg-subtle)' }}>
                  {(rep.author || rep.date) && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink-muted)', marginBottom: 4 }}>
                      <span>{rep.author || '返信'}</span>
                      {rep.date && <span className="mono">{rep.date}</span>}
                    </div>
                  )}
                  <div style={{ fontSize: 12.5, lineHeight: 1.65, color: 'var(--ink-secondary)', whiteSpace: 'pre-wrap' }}>
                    {rep.body}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Reply / Follow-up Button */}
          {detail.replyUrl && (
            <a
              href={detail.replyUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-primary"
              style={{ marginTop: 4 }}
            >
              <Reply size={15} />
              <span>{detail.kind === 'inquiry' ? '再質問する（公式CCS）' : 'CCSで返信・質問する'}</span>
              <ExternalLink size={14} />
            </a>
          )}
        </>
      ) : null}
    </div>
  );
}

export function MessageDetailSheet({
  open,
  onClose,
  ...rest
}: MessageDetailSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} wide>
      <MessageDetailContent showClose onClose={onClose} {...rest} />
    </BottomSheet>
  );
}
