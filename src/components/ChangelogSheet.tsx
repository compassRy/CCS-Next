import { History, Sparkles, X } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { CHANGELOG_ENTRIES } from '../data/changelog';

interface ChangelogSheetProps {
  open: boolean;
  onClose: () => void;
}

export function ChangelogSheet({ open, onClose }: ChangelogSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} wide>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={18} />
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>アップデート内容</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
          NEXGU（ネグ）の更新履歴です。最新の機能追加や不具合修正を確認できます。
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {CHANGELOG_ENTRIES.map((entry) => (
            <div
              key={entry.id}
              className="card"
              style={{
                padding: '15px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                borderColor: entry.isLatest ? 'var(--ink)' : undefined,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  {entry.isLatest && (
                    <span
                      className="tag tag-solid"
                      style={{ fontSize: 10, padding: '2px 7px', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                    >
                      <Sparkles size={10} />
                      最新
                    </span>
                  )}
                  <span className="tag mono" style={{ fontSize: 10.5, padding: '2px 8px' }}>
                    {entry.version}
                  </span>
                </div>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                  {entry.date}
                </span>
              </div>

              <div style={{ fontSize: 14.5, fontWeight: 700, lineHeight: 1.4 }}>
                {entry.title}
              </div>

              <ul
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                  fontSize: 12.5,
                  lineHeight: 1.6,
                  color: 'var(--ink-secondary)',
                }}
              >
                {entry.items.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </BottomSheet>
  );
}
