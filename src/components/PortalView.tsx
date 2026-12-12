import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronRight,
  Copy,
  ExternalLink,
  LogOut,
  MessageSquarePlus,
  Moon,
  Sun,
  Sliders,
  Globe,
  FileCode2,
  Sparkles,
} from 'lucide-react';
import type { MenuLinkItem, PortalPayload, ThemeMode } from '../types';

interface PortalViewProps {
  portal: PortalPayload;
  theme: ThemeMode;
  reducedMotion: boolean;
  onToggleTheme: () => void;
  onToggleMotion: () => void;
  onOpenMenuLink: (item: MenuLinkItem) => void;
  onOpenCurrentLiveDoc: () => void;
  onCopyDiagnostics?: () => void;
  onOpenFeedback?: () => void;
  onLogout: () => void;
}

export function PortalView({
  portal,
  theme,
  reducedMotion,
  onToggleTheme,
  onToggleMotion,
  onOpenMenuLink,
  onOpenCurrentLiveDoc,
  onCopyDiagnostics,
  onOpenFeedback,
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

      {/* Live Document Reader Button when connected to real CCS2 */}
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

      {/* Grouped CCS2 Portal Menu Links & Settings in Responsive 2-Column Grid */}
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

      {/* App Preferences */}
      <section>
        <div className="section-header">
          <span className="section-title">設定</span>
        </div>

        <div className="card" style={{ padding: 6 }}>
          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            onClick={onToggleTheme}
            style={{
              width: '100%',
              padding: '13px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              {theme === 'light' ? <Sun size={16} /> : <Moon size={16} />}
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>外観テーマ</div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {theme === 'light' ? 'ライト（白基調）' : 'ダーク（黒基調）'}
                </div>
              </div>
            </div>
            <span className="tag mono" style={{ fontSize: 10 }}>
              {theme === 'light' ? 'LIGHT' : 'DARK'}
            </span>
          </motion.button>

          <div className="hairline" style={{ margin: '0 12px', width: 'auto' }} />

          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            onClick={onToggleMotion}
            style={{
              width: '100%',
              padding: '13px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              <Sliders size={16} />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>アニメーション強度</div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {reducedMotion ? '控えめ（省モーション）' : 'フルアニメーション（標準）'}
                </div>
              </div>
            </div>
            <span className="tag mono" style={{ fontSize: 10 }}>
              {reducedMotion ? 'CALM' : 'DYNAMIC'}
            </span>
          </motion.button>

          {portal.mode === 'live' && onCopyDiagnostics && (
            <>
              <div className="hairline" style={{ margin: '0 12px', width: 'auto' }} />
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={onCopyDiagnostics}
                style={{
                  width: '100%',
                  padding: '13px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}>
                  <Copy size={16} />
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>CCS 構造診断データをコピー</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      時間割や表示が崩れるときの解析用・パスワードは含まれません
                    </div>
                  </div>
                </div>
                <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
              </motion.button>
            </>
          )}

          {onOpenFeedback && (
            <>
              <div className="hairline" style={{ margin: '0 12px', width: 'auto' }} />
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={onOpenFeedback}
                style={{
                  width: '100%',
                  padding: '13px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}>
                  <MessageSquarePlus size={16} />
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>改善案・要望を送る</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      機能追加・デザイン・不具合など
                    </div>
                  </div>
                </div>
                <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
              </motion.button>
            </>
          )}

          <div className="hairline" style={{ margin: '0 12px', width: 'auto' }} />

          <a
            href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Login/LOGINCCS.aspx"
            target="_blank"
            rel="noreferrer"
            style={{
              width: '100%',
              padding: '13px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              <Globe size={16} />
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>公式CCSをブラウザで開く</div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  公式ポータル
                </div>
              </div>
            </div>
            <ExternalLink size={15} color="var(--ink-muted)" />
          </a>
        </div>
      </section>
      </div>

      {/* Logout / Switch Mode */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.98 }}
        onClick={onLogout}
        className="btn-secondary"
        style={{ marginBottom: 8 }}
      >
        {portal.mode === 'demo' ? <Sparkles size={15} /> : <LogOut size={15} />}
        <span>{portal.mode === 'demo' ? 'デモを終了してログイン画面へ' : 'ログアウト'}</span>
      </motion.button>
    </motion.div>
  );
}
