import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { NoticeItem } from '../types';

interface NoticesViewProps {
  notices: NoticeItem[];
  onSelectNotice: (notice: NoticeItem) => void;
  onMarkAllRead: () => void;
}

type CategoryFilter = 'all' | NoticeItem['category'];

const CATEGORIES: { key: CategoryFilter; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'important', label: '重要' },
  { key: 'class_change', label: '授業変更' },
  { key: 'academic', label: '教務・連絡' },
  { key: 'career', label: 'キャリア' },
];

export function NoticesView({ notices, onSelectNotice, onMarkAllRead }: NoticesViewProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');

  const unreadCount = notices.filter((n) => n.unread).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notices.filter((n) => {
      if (filter !== 'all' && n.category !== filter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.sender.toLowerCase().includes(q)
      );
    });
  }, [notices, filter, query]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Search + Mark All Read */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div className="input-wrap" style={{ flex: 1 }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 12,
              color: 'var(--ink-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            className="input-field"
            style={{ height: 40, paddingLeft: 36, paddingRight: query ? 36 : 12, fontSize: 13.5 }}
            placeholder="キーワード・発信元で検索"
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

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="tabular"
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--accent-ink)',
              whiteSpace: 'nowrap',
              padding: '6px 4px',
            }}
          >
            すべて既読（{unreadCount}）
          </button>
        )}
      </div>

      {/* Category Filter */}
      <div className="scroll-row">
        {CATEGORIES.map((cat) => {
          const active = filter === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => setFilter(cat.key)}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                fontSize: 12.5,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                background: active ? 'var(--accent)' : 'var(--surface)',
                color: active ? '#ffffff' : 'var(--ink-secondary)',
                border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                transition: 'background-color 0.15s ease, color 0.15s ease',
              }}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Notices List */}
      {filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--ink-muted)', fontSize: 13 }}>
          該当するお知らせはありません。
        </div>
      ) : (
        <div className="group-card">
          {filtered.map((notice, idx) => (
            <div key={notice.id}>
              <button
                type="button"
                onClick={() => onSelectNotice(notice)}
                className="list-row list-row-interactive"
                style={{ flexDirection: 'column', alignItems: 'stretch', gap: 5 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    {notice.unread && (
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: 'var(--accent)',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    {notice.category === 'important' && <span className="badge-danger">重要</span>}
                    {notice.category === 'class_change' && <span className="badge-warn">授業変更</span>}
                    <span
                      style={{
                        fontSize: 11.5,
                        color: 'var(--ink-muted)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {notice.sender}
                    </span>
                  </div>
                  <span className="tabular" style={{ fontSize: 11.5, color: 'var(--ink-muted)', flexShrink: 0 }}>
                    {notice.date}
                  </span>
                </div>

                <div
                  style={{
                    fontSize: 14,
                    fontWeight: notice.unread ? 700 : 600,
                    lineHeight: 1.4,
                    color: 'var(--ink)',
                  }}
                >
                  {notice.title}
                </div>

                {notice.summary && notice.summary !== notice.title && (
                  <p
                    style={{
                      margin: 0,
                      fontSize: 12,
                      color: 'var(--ink-secondary)',
                      lineHeight: 1.5,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {notice.summary}
                  </p>
                )}
              </button>
              {idx < filtered.length - 1 && <div className="hairline" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
