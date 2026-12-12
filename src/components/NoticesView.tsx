import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Paperclip, Search, X } from 'lucide-react';
import { isRecentNotificationDate } from '../utils/dates';
import type { NoticeItem } from '../types';

interface NoticesViewProps {
  notices: NoticeItem[];
  onSelectNotice: (notice: NoticeItem) => void;
}

type CategoryFilter = 'all' | NoticeItem['category'];

const CATEGORIES: { key: CategoryFilter; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'important', label: '重要' },
  { key: 'class_change', label: '授業変更' },
  { key: 'academic', label: '教務・連絡' },
  { key: 'career', label: 'キャリア' },
];

function categoryLabel(cat: NoticeItem['category']) {
  switch (cat) {
    case 'important':
      return '重要';
    case 'class_change':
      return '授業変更';
    case 'career':
      return 'キャリア';
    default:
      return '教務';
  }
}

export function NoticesView({ notices, onSelectNotice }: NoticesViewProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [recentOnly, setRecentOnly] = useState(false);

  const recentCount = notices.filter((n) => isRecentNotificationDate(n.date, 3)).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notices.filter((n) => {
      if (recentOnly && !isRecentNotificationDate(n.date, 3)) return false;
      if (filter !== 'all' && n.category !== filter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.sender.toLowerCase().includes(q)
      );
    });
  }, [notices, filter, query, recentOnly]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <div>
          {recentCount > 0 && (
            <div className="mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: 'var(--ink-muted)' }}>
              新着 {recentCount}件
            </div>
          )}
          <h2 style={{ margin: '2px 0 0', fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
            お知らせ
          </h2>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={() => setRecentOnly((v) => !v)}
          className={`tag ${recentOnly ? 'tag-solid' : ''}`}
          style={{ fontSize: 11, padding: '6px 11px' }}
        >
          <span>新着のみ</span>
        </motion.button>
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
          placeholder="キーワード・発信元で検索..."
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

      {/* Animated Category Pills */}
      <div className="scroll-row">
        {CATEGORIES.map((cat) => {
          const active = filter === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => setFilter(cat.key)}
              style={{
                position: 'relative',
                padding: '7px 14px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                color: active ? 'var(--inverted-ink)' : 'var(--ink-secondary)',
                border: active ? '1px solid transparent' : '1px solid var(--border)',
                zIndex: 1,
                transition: 'color 0.2s ease',
              }}
            >
              {active && (
                <motion.span
                  layoutId="notice-category-pill"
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
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Notices Feed */}
      <div className="card-grid-2">
        <AnimatePresence mode="popLayout">
          {filtered.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="card"
              style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '32px 16px', color: 'var(--ink-muted)', fontSize: 13 }}
            >
              該当するお知らせはありません。
            </motion.div>
          ) : (
            filtered.map((notice) => (
              <motion.button
                layout
                key={notice.id}
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                whileTap={{ scale: 0.985 }}
                onClick={() => onSelectNotice(notice)}
                className="card card-interactive"
                style={{
                  textAlign: 'left',
                  width: '100%',
                  padding: '15px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    {isRecentNotificationDate(notice.date, 3) && (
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
                    <span
                      className={`tag ${notice.category === 'important' ? 'tag-solid' : ''}`}
                      style={{ fontSize: 10, padding: '2px 8px' }}
                    >
                      {categoryLabel(notice.category)}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{notice.sender}</span>
                  </div>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                    {notice.date}
                  </span>
                </div>

                <div
                  style={{
                    fontSize: 14,
                    fontWeight: notice.unread ? 700 : 600,
                    lineHeight: 1.42,
                    color: 'var(--ink)',
                  }}
                >
                  {notice.title}
                </div>

                <p
                  style={{
                    margin: 0,
                    fontSize: 12,
                    color: 'var(--ink-secondary)',
                    lineHeight: 1.55,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {notice.summary}
                </p>

                {notice.attachments && notice.attachments.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--ink-muted)' }}>
                    <Paperclip size={12} />
                    <span>添付ファイル {notice.attachments.length}件</span>
                  </div>
                )}
              </motion.button>
            ))
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
