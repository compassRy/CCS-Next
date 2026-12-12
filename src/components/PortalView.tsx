import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronRight,
  FileCode2,
} from 'lucide-react';
import type { MenuLinkItem, PortalPayload } from '../types';

interface PortalViewProps {
  portal: PortalPayload;
  onOpenMenuLink: (item: MenuLinkItem) => void;
  onOpenCurrentLiveDoc: () => void;
}

export function PortalView({
  portal,
  onOpenMenuLink,
  onOpenCurrentLiveDoc,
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
  const radius = 35;
  const circumference = 2 * Math.PI * radius;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
    >
      {/* Header */}
      <div>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
          メニュー
        </h2>
      </div>

      {/* Profile + Animated Credits Ring Card */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {portal.mode === 'demo' && (
              <span className="tag tag-solid mono" style={{ fontSize: 10 }}>
                DEMO
              </span>
            )}
            <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              {portal.profile.loginId}
            </span>
          </div>
          <div style={{ fontSize: 18, fontWeight: 700, marginTop: 8 }}>{portal.profile.name}</div>
          {portal.profile.department && (
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>
              {portal.profile.department}
            </div>
          )}
          {(portal.profile.gpa !== undefined || portal.profile.earnedCredits !== undefined) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 8 }}>
              {portal.profile.gpa !== undefined && (
                <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  GPA <strong style={{ color: 'var(--ink)' }}>{portal.profile.gpa.toFixed(2)}</strong>
                  {portal.profile.earnedCredits !== undefined && (
                    <span> · 卒業まであと {remaining}単位</span>
                  )}
                </div>
              )}
              {portal.profile.earnedCredits !== undefined && (
                <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                  修得 <strong className="mono" style={{ color: 'var(--ink)' }}>{earned}</strong> /{' '}
                  <span className="mono">{required}</span>単位
                  {typeof inProgress === 'number' && inProgress > 0 && (
                    <span style={{ color: 'var(--ink-muted)' }}>（履修中 {inProgress}単位）</span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {portal.profile.earnedCredits !== undefined && (
          <div
            aria-label={`卒業単位の達成率 ${Math.round(progress * 100)}%（修得 ${earned} / ${required}単位）`}
            style={{ position: 'relative', width: 84, height: 84, flexShrink: 0, display: 'grid', placeItems: 'center' }}
          >
            <svg width="84" height="84" viewBox="0 0 84 84" style={{ transform: 'rotate(-90deg)' }}>
              <circle
                cx="42"
                cy="42"
                r={radius}
                fill="none"
                stroke="var(--bg-muted)"
                strokeWidth="5.5"
              />
              <motion.circle
                cx="42"
                cy="42"
                r={radius}
                fill="none"
                stroke="var(--ink)"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: circumference * (1 - progress) }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              />
            </svg>
            <div style={{ position: 'absolute', textAlign: 'center', lineHeight: 1.15 }}>
              <div className="mono" style={{ fontSize: 14.5, fontWeight: 700 }}>
                {Math.round(progress * 100)}%
              </div>
              <div style={{ fontSize: 9.5, fontWeight: 600, color: 'var(--ink-muted)', marginTop: 2 }}>
                卒業単位
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Document Reader Button when connected to real CCS */}
      {portal.mode === 'live' && portal.cleanDocument && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.985 }}
          onClick={onOpenCurrentLiveDoc}
          className="hero-card dot-surface-inverted"
          style={{
            padding: '16px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            textAlign: 'left',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <FileCode2 size={18} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>CCS トップページを開く</div>
              <div style={{ fontSize: 11, color: 'var(--inverted-muted)', marginTop: 2 }}>
                ポータル本文をこのまま表示
              </div>
            </div>
          </div>
          <ChevronRight size={16} />
        </motion.button>
      )}

      {/* Grouped CCS Portal Menu Links in Responsive 2-Column Grid */}
      {groupedMenus.length > 0 ? (
        <div className="portal-grid">
          {groupedMenus.map(([section, items]) => (
            <section key={section}>
              <div className="section-header">
                <span className="section-title">{section}</span>
                <span className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>
                  {items.length}
                </span>
              </div>

              <div className="card" style={{ padding: 6 }}>
                {items.map((item, idx) => (
                  <div key={item.id}>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => onOpenMenuLink(item)}
                      style={{
                        width: '100%',
                        padding: '13px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        textAlign: 'left',
                        borderRadius: 12,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600 }}>{item.label}</div>
                        {item.description && (
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                            {item.description}
                          </div>
                        )}
                      </div>
                      <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                    </motion.button>
                    {idx < items.length - 1 && (
                      <div className="hairline" style={{ margin: '0 12px', width: 'auto' }} />
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="card" style={{ padding: '24px 16px', textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)' }}>
          メニュー項目はありません。
        </div>
      )}
    </motion.div>
  );
}
