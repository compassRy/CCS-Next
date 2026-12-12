import { useMemo } from 'react';
import { ChevronRight, ExternalLink, LogOut } from 'lucide-react';
import type { MenuLinkItem, PortalPayload, ThemeMode } from '../types';

interface PortalViewProps {
  portal: PortalPayload;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenMenuLink: (item: MenuLinkItem) => void;
  onOpenCurrentLiveDoc: () => void;
  onCopyDiagnostics?: () => void;
  onLogout: () => void;
}

export function PortalView({
  portal,
  theme,
  onToggleTheme,
  onOpenMenuLink,
  onOpenCurrentLiveDoc,
  onCopyDiagnostics,
  onLogout,
}: PortalViewProps) {
  const groupedMenus = useMemo(() => {
    const map = new Map<string, MenuLinkItem[]>();
    for (const item of portal.menuLinks) {
      const list = map.get(item.section) || [];
      list.push(item);
      map.set(item.section, list);
    }
    return Array.from(map.entries());
  }, [portal.menuLinks]);

  const earned = portal.profile.earnedCredits ?? 0;
  const required = portal.profile.requiredCredits ?? 124;
  const remaining = Math.max(0, required - earned);
  const inProgress = portal.profile.inProgressCredits;
  const progress = Math.min(1, required > 0 ? earned / required : 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Profile & Graduation Credits Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ fontSize: 17, fontWeight: 700 }}>{portal.profile.name}</div>
            <span className="tabular" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              {portal.profile.loginId}
            </span>
          </div>
          {portal.profile.department && (
            <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
              {portal.profile.department}
            </div>
          )}
        </div>

        {(portal.profile.earnedCredits !== undefined || portal.profile.gpa !== undefined) && (
          <>
            <div className="hairline" />
            {portal.profile.earnedCredits !== undefined && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ fontWeight: 600 }}>卒業単位</span>
                  <span className="tabular">
                    <strong>{Math.round(progress * 100)}%</strong>
                    <span style={{ color: 'var(--ink-secondary)', marginLeft: 6, fontSize: 12 }}>
                      {earned} / {required}単位
                    </span>
                  </span>
                </div>
                <div style={{ height: 6, borderRadius: 99, background: 'var(--bg-muted)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.round(progress * 100)}%`,
                      background: 'var(--accent)',
                      borderRadius: 99,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="tabular" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
              {[
                portal.profile.earnedCredits !== undefined ? `あと ${remaining}単位` : null,
                typeof inProgress === 'number' && inProgress > 0 ? `履修中 ${inProgress}単位` : null,
                portal.profile.gpa !== undefined ? `GPA ${portal.profile.gpa.toFixed(2)}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </>
        )}
      </div>

      {/* Grouped CCS2 Portal Menu Links */}
      {groupedMenus.map(([section, items], sectionIdx) => (
        <section key={section}>
          <div className="section-header">
            <span className="section-title">{section}</span>
          </div>

          <div className="group-card">
            {portal.mode === 'live' && portal.cleanDocument && sectionIdx === 0 && (
              <>
                <button
                  type="button"
                  onClick={onOpenCurrentLiveDoc}
                  className="list-row list-row-interactive"
                >
                  <span style={{ fontSize: 13.5, fontWeight: 600 }}>CCS2 トップページを開く</span>
                  <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                </button>
                <div className="hairline" />
              </>
            )}

            {items.map((item, idx) => (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() => onOpenMenuLink(item)}
                  className="list-row list-row-interactive"
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 500 }}>{item.label}</div>
                    {item.description && (
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {item.description}
                      </div>
                    )}
                  </div>
                  <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                </button>
                {idx < items.length - 1 && <div className="hairline" />}
              </div>
            ))}
          </div>
        </section>
      ))}

      {/* Settings */}
      <section>
        <div className="section-header">
          <span className="section-title">設定</span>
        </div>

        <div className="group-card">
          <button
            type="button"
            onClick={onToggleTheme}
            className="list-row list-row-interactive"
          >
            <span style={{ fontSize: 13.5, fontWeight: 500 }}>ダークモード</span>
            <span style={{ fontSize: 12.5, color: 'var(--ink-muted)', fontWeight: 600 }}>
              {theme === 'dark' ? 'オン' : 'オフ'}
            </span>
          </button>

          <div className="hairline" />

          <a
            href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Login/LOGINCCS.aspx"
            target="_blank"
            rel="noreferrer"
            className="list-row list-row-interactive"
          >
            <span style={{ fontSize: 13.5, fontWeight: 500 }}>公式CCS2をブラウザで開く</span>
            <ExternalLink size={15} color="var(--ink-muted)" />
          </a>
        </div>
      </section>

      <button
        type="button"
        onClick={onLogout}
        className="btn-secondary"
      >
        <LogOut size={15} />
        <span>{portal.mode === 'demo' ? 'ログイン画面へ戻る' : 'ログアウト'}</span>
      </button>

      {portal.mode === 'live' && onCopyDiagnostics && (
        <button
          type="button"
          onClick={onCopyDiagnostics}
          style={{
            fontSize: 12,
            color: 'var(--ink-muted)',
            textAlign: 'center',
            padding: '2px 0 6px',
            textDecoration: 'underline',
          }}
        >
          表示の不具合を報告する（構造データコピー）
        </button>
      )}
    </div>
  );
}
