import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mail,
  PenSquare,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { MessageDetailContent } from './MessageDetailSheet';
import { isRecentNotificationDate } from '../utils/dates';
import type {
  CcsMessageCounts,
  CcsMessageDetail,
  CcsMessageItem,
  CcsMessageListData,
  MessageFolder,
  PostbackAction,
} from '../types';

interface MessagesViewProps {
  folder: MessageFolder;
  page: number;
  data: CcsMessageListData | null;
  recentCounts?: CcsMessageCounts;
  loading: boolean;
  error: string | null;
  isLive: boolean;
  onChangeFolder: (folder: MessageFolder) => void;
  onChangePage: (page: number) => void;
  onRefresh: () => void;
  onSelectMessage: (msg: CcsMessageItem) => void;
  selectedMessageId?: string | null;
  detailLoading?: boolean;
  detail?: CcsMessageDetail | null;
  detailPreview?: CcsMessageItem | null;
  detailError?: string | null;
  onCloseDetail?: () => void;
  onRetryDetail?: () => void;
  onNotify?: (msg: string) => void;
  onOpenLiveLink?: (url?: string | null, postback?: PostbackAction | null) => void;
}

const FOLDERS: { key: MessageFolder; label: string }[] = [
  { key: 'all', label: '全て' },
  { key: 'jugyou', label: '授業連絡' },
  { key: 'hitudoku', label: '必読情報' },
  { key: 'soudan', label: '問合せ相談' },
  { key: 'reply', label: '質問・返信' },
];

export function MessagesView({
  folder,
  page,
  data,
  recentCounts,
  loading,
  error,
  isLive,
  onChangeFolder,
  onChangePage,
  onRefresh,
  onSelectMessage,
  selectedMessageId = null,
  detailLoading = false,
  detail = null,
  detailPreview = null,
  detailError = null,
  onCloseDetail = () => {},
  onRetryDetail = () => {},
  onNotify = () => {},
  onOpenLiveLink = () => {},
}: MessagesViewProps) {
  const [query, setQuery] = useState('');
  const [recentOnly, setRecentOnly] = useState(false);

  const messages = data?.messages || [];
  const counts: CcsMessageCounts = recentCounts || {
    all: messages.filter((m) => isRecentNotificationDate(m.date, 3)).length,
    jugyou: messages.filter((m) => m.category === '授業連絡' && isRecentNotificationDate(m.date, 3)).length,
    hitudoku: messages.filter((m) => m.category === '必読情報' && isRecentNotificationDate(m.date, 3)).length,
    soudan: messages.filter((m) => m.kind === 'inquiry' && isRecentNotificationDate(m.date, 3)).length,
    reply: 0,
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return messages.filter((m) => {
      if (recentOnly && !isRecentNotificationDate(m.date, 3)) return false;
      if (!q) return true;
      return (
        m.subject.toLowerCase().includes(q) ||
        m.sender.toLowerCase().includes(q) ||
        (m.courseName || '').toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [messages, query, recentOnly]);

  const composeUrl =
    data?.composeUrl || 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP10122.aspx?mode=add';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
        <div>
          {counts.all > 0 && (
            <div className="mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: 'var(--ink-muted)' }}>
              新着 {counts.all}件
            </div>
          )}
          <h2 style={{ margin: '2px 0 0', fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
            メッセージ
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => setRecentOnly((v) => !v)}
            className={`tag ${recentOnly ? 'tag-solid' : ''}`}
            style={{ fontSize: 11, padding: '6px 10px' }}
          >
            <span>新着のみ</span>
          </motion.button>

          {isLive && (
            <a
              href={composeUrl}
              target="_blank"
              rel="noreferrer"
              className="tag"
              style={{ fontSize: 11, padding: '6px 10px' }}
              title="公式CCSで問合せ相談を作成"
            >
              <PenSquare size={12} />
              <span>新規相談</span>
            </a>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={onRefresh}
            className="icon-btn"
            style={{ width: 32, height: 32 }}
            aria-label="メッセージを更新"
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
          </motion.button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="input-wrap">
        <Search
          size={15}
          style={{
            position: 'absolute',
            left: 14,
            color: 'var(--ink-muted)',
            pointerEvents: 'none',
          }}
        />
        <input
          type="text"
          className="input-field"
          style={{ height: 44, paddingLeft: 40, paddingRight: query ? 38 : 14, fontSize: 13 }}
          placeholder="件名・科目名・連絡元で検索..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button
            type="button"
            className="input-icon-right"
            onClick={() => setQuery('')}
            aria-label="検索をクリア"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {/* Animated Folder Pills */}
      <div className="scroll-row">
        {FOLDERS.map((item) => {
          const active = folder === item.key;
          const badge = counts[item.key];
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onChangeFolder(item.key)}
              style={{
                position: 'relative',
                padding: '7px 13px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                color: active ? 'var(--inverted-ink)' : 'var(--ink-secondary)',
                border: active ? '1px solid transparent' : '1px solid var(--border)',
                zIndex: 1,
                transition: 'color 0.2s ease',
              }}
            >
              {active && (
                <motion.span
                  layoutId="message-folder-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: 999,
                    background: 'var(--inverted-bg)',
                    zIndex: -1,
                  }}
                />
              )}
              <span>{item.label}</span>
              {badge > 0 && (
                <span
                  className="mono"
                  style={{
                    fontSize: 10,
                    opacity: active ? 0.85 : 0.7,
                  }}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Master-Detail Split Workspace on Desktop, Single Column on Mobile/Tablet */}
      <div className="messages-split">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          {/* Error State */}
          {error && (
            <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>{error}</div>
              <motion.button type="button" whileTap={{ scale: 0.98 }} className="btn-secondary" onClick={onRefresh}>
                <RefreshCw size={14} />
                <span>再読み込み</span>
              </motion.button>
            </div>
          )}

          {/* Message List / Skeletons */}
          <div>
            {loading && !data ? (
              <div className="home-group-card">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i}>
                    <div
                      style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10, opacity: 0.5 }}
                    >
                      <div style={{ width: '42%', height: 12, borderRadius: 6, background: 'var(--bg-muted)' }} />
                      <div style={{ width: '88%', height: 15, borderRadius: 6, background: 'var(--bg-muted)' }} />
                      <div style={{ width: '56%', height: 11, borderRadius: 6, background: 'var(--bg-muted)' }} />
                    </div>
                    {i < 3 && <div className="hairline" style={{ margin: '0 16px', width: 'auto' }} />}
                  </div>
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div
                className="card"
                style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--ink-muted)', fontSize: 13 }}
              >
                {recentOnly ? '新着のメッセージはありません。' : '該当するメッセージはありません。'}
              </div>
            ) : (
              <div className="home-group-card">
                {filtered.map((msg, idx) => {
                  const isSelected = selectedMessageId === msg.id;
                  const isUrgent = /至急/.test(msg.statusText || '');
                  const shortDate = msg.date.replace(/^20\d{2}\//, '');
                  return (
                    <div key={msg.id}>
                      <button
                        type="button"
                        onClick={() => onSelectMessage(msg)}
                        className="home-row"
                        style={{
                          padding: '15px 16px',
                          alignItems: 'center',
                          background: isSelected
                            ? 'var(--bg-muted)'
                            : isUrgent
                              ? 'rgba(220, 38, 38, 0.06)'
                              : undefined,
                          borderLeft: isUrgent ? '3px solid #dc2626' : undefined,
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                            {msg.unread && (
                              <span
                                style={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: '50%',
                                  background: isUrgent ? '#dc2626' : 'var(--ink)',
                                  flexShrink: 0,
                                }}
                              />
                            )}
                            {isUrgent && (
                              <span
                                className="status-pill is-cancel"
                                style={{
                                  fontSize: 10,
                                  padding: '1px 7px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                  flexShrink: 0,
                                }}
                              >
                                <AlertTriangle size={10} />
                                至急
                              </span>
                            )}
                            <span
                              className={`tag ${msg.category === '授業連絡' ? 'tag-solid' : ''}`}
                              style={{ fontSize: 10, padding: '1px 7px', flexShrink: 0 }}
                            >
                              {msg.category}
                            </span>
                            <span
                              style={{
                                fontSize: 12,
                                color: 'var(--ink-secondary)',
                                fontWeight: 500,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {msg.courseName || msg.sender}
                            </span>
                            <span
                              className="mono"
                              style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginLeft: 'auto', flexShrink: 0 }}
                            >
                              {shortDate}
                            </span>
                          </div>

                          <div
                            style={{
                              fontSize: 15,
                              fontWeight: msg.unread ? 700 : 600,
                              lineHeight: 1.45,
                              color: 'var(--ink)',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            {msg.subject}
                          </div>

                          {(msg.courseName || msg.deadline || msg.closed) && (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                fontSize: 11.5,
                                color: 'var(--ink-muted)',
                              }}
                            >
                              {msg.courseName && (
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {msg.sender}
                                </span>
                              )}
                              {msg.deadline && (
                                <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                                  <Clock size={10} />
                                  {msg.deadline.replace(/^20\d{2}\//, '')}まで
                                </span>
                              )}
                              {msg.closed && (
                                <span className="tag" style={{ fontSize: 9.5, padding: '1px 6px' }}>
                                  終了
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        <ChevronRight size={16} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                      </button>
                      {idx < filtered.length - 1 && (
                        <div className="hairline" style={{ margin: '0 16px', width: 'auto' }} />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pagination */}
          {data && data.totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                paddingTop: 4,
              }}
            >
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                disabled={!data.hasPrev || loading}
                onClick={() => onChangePage(Math.max(1, page - 1))}
                className="tag"
                style={{ padding: '7px 12px', opacity: data.hasPrev ? 1 : 0.4 }}
              >
                <ChevronLeft size={14} />
                <span>前へ</span>
              </motion.button>

              <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {data.page} / {data.totalPages}
              </span>

              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                disabled={!data.hasNext || loading}
                onClick={() => onChangePage(page + 1)}
                className="tag"
                style={{ padding: '7px 12px', opacity: data.hasNext ? 1 : 0.4 }}
              >
                <span>次へ</span>
                <ChevronRight size={14} />
              </motion.button>
            </div>
          )}
        </div>

        {/* Desktop Inline Detail Pane (>= 1024px) */}
        <div className="messages-detail-pane">
          {detailPreview ? (
            <div className="card" style={{ padding: 22 }}>
              <MessageDetailContent
                loading={detailLoading}
                detail={detail}
                preview={detailPreview}
                error={detailError}
                isLive={isLive}
                showClose={false}
                onClose={onCloseDetail}
                onRetry={onRetryDetail}
                onNotify={onNotify}
                onOpenLiveLink={onOpenLiveLink}
              />
            </div>
          ) : (
            <div
              className="card"
              style={{
                padding: '64px 24px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                textAlign: 'center',
                color: 'var(--ink-muted)',
              }}
            >
              <Mail size={26} strokeWidth={1.6} />
              <div style={{ fontSize: 13 }}>メッセージを選択するとここに本文が表示されます</div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
