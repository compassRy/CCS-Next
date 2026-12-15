import { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Bell, Check, ChevronRight, FileText, Mail, X } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import type { CcsMessageItem, NoticeItem } from '../types';

interface UpdatesOverlaySheetProps {
  open: boolean;
  messages: CcsMessageItem[];
  notices: NoticeItem[];
  onSelectMessage: (msg: CcsMessageItem, hideToday?: boolean) => void;
  onSelectNotice: (notice: NoticeItem, hideToday?: boolean) => void;
  onDismissAll: (hideToday?: boolean) => void;
}

export function UpdatesOverlaySheet({
  open,
  messages,
  notices,
  onSelectMessage,
  onSelectNotice,
  onDismissAll,
}: UpdatesOverlaySheetProps) {
  const [hideToday, setHideToday] = useState(false);
  const totalCount = messages.length + notices.length;

  return (
    <BottomSheet open={open && totalCount > 0} onClose={() => onDismissAll(hideToday)}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Bell size={18} />
              <h3 style={{ margin: 0, fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em' }}>
                新着のお知らせ・メッセージ
              </h3>
              <span className="tag tag-solid mono" style={{ fontSize: 11, padding: '2px 8px' }}>
                {totalCount}件
              </span>
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              タップするとそのまま本文を確認できます
            </p>
          </div>

          <button
            type="button"
            onClick={() => onDismissAll(hideToday)}
            className="icon-btn"
            aria-label="閉じる"
            style={{ width: 32, height: 32, flexShrink: 0 }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Unseen Messages */}
        {messages.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="section-header" style={{ marginBottom: 0 }}>
              <span className="section-title">メッセージ</span>
              <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                {messages.length}件
              </span>
            </div>

            <div className="home-group-card">
              {messages.map((msg, idx) => (
                <div key={msg.id}>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.99 }}
                    className="home-row"
                    style={{ padding: '13px 14px' }}
                    onClick={() => onSelectMessage(msg, hideToday)}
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
                      <Mail size={16} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {msg.unread && (
                          <span
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: '50%',
                              background: /至急/.test(msg.statusText || '') ? '#dc2626' : 'var(--ink)',
                              flexShrink: 0,
                            }}
                          />
                        )}
                        {/至急/.test(msg.statusText || '') && (
                          <span
                            className="status-pill is-cancel"
                            style={{
                              fontSize: 10,
                              padding: '1px 6px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                              flexShrink: 0,
                            }}
                          >
                            <AlertTriangle size={9} />
                            至急
                          </span>
                        )}
                        <span className="tag" style={{ fontSize: 10, padding: '1px 7px' }}>
                          {msg.category}
                        </span>
                        <span
                          style={{
                            fontSize: 11.5,
                            color: 'var(--ink-muted)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {msg.courseName || msg.sender}
                        </span>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 'auto', flexShrink: 0 }}>
                          {msg.date}
                        </span>
                      </div>
                      <div
                        style={{
                          marginTop: 4,
                          fontSize: 14.5,
                          fontWeight: 700,
                          lineHeight: 1.4,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {msg.subject}
                      </div>
                    </div>
                    <ChevronRight size={16} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  </motion.button>
                  {idx < messages.length - 1 && (
                    <div className="hairline" style={{ margin: '0 14px', width: 'auto' }} />
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Unseen Notices */}
        {notices.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="section-header" style={{ marginBottom: 0 }}>
              <span className="section-title">お知らせ</span>
              <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                {notices.length}件
              </span>
            </div>

            <div className="home-group-card">
              {notices.map((notice, idx) => (
                <div key={notice.id}>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.99 }}
                    className="home-row"
                    style={{ padding: '13px 14px' }}
                    onClick={() => onSelectNotice(notice, hideToday)}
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
                      <FileText size={16} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {notice.unread && (
                          <span
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: '50%',
                              background: 'var(--ink)',
                              flexShrink: 0,
                            }}
                          />
                        )}
                        <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                          {notice.sender}
                        </span>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 'auto', flexShrink: 0 }}>
                          {notice.date}
                        </span>
                      </div>
                      <div
                        style={{
                          marginTop: 4,
                          fontSize: 14.5,
                          fontWeight: 600,
                          lineHeight: 1.4,
                        }}
                      >
                        {notice.title}
                      </div>
                    </div>
                    <ChevronRight size={16} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  </motion.button>
                  {idx < notices.length - 1 && (
                    <div className="hairline" style={{ margin: '0 14px', width: 'auto' }} />
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 今日は表示しない チェックボックス */}
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '4px 2px',
            cursor: 'pointer',
            userSelect: 'none',
            fontSize: 12.5,
            color: 'var(--ink-secondary)',
          }}
        >
          <input
            type="checkbox"
            checked={hideToday}
            onChange={(e) => setHideToday(e.target.checked)}
            style={{
              position: 'absolute',
              opacity: 0,
              width: 1,
              height: 1,
              pointerEvents: 'none',
            }}
          />
          <span
            style={{
              width: 19,
              height: 19,
              borderRadius: 6,
              border: `1.5px solid ${hideToday ? 'var(--inverted-bg)' : 'var(--border-strong)'}`,
              background: hideToday ? 'var(--inverted-bg)' : 'transparent',
              color: 'var(--inverted-ink)',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
              transition: 'all 0.16s ease',
            }}
          >
            {hideToday && <Check size={12} strokeWidth={2.8} />}
          </span>
          <span>今日は表示しない</span>
        </label>

        {/* Footer action */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.985 }}
          onClick={() => onDismissAll(hideToday)}
          className="btn-primary"
          style={{ width: '100%', marginTop: 2 }}
        >
          確認しました
        </motion.button>
      </div>
    </BottomSheet>
  );
}
