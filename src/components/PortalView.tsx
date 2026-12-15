import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Award,
  ChevronRight,
  ExternalLink,
  FileCode2,
  QrCode,
} from 'lucide-react';
import { getYearProgress, type YearProgressMode } from '../utils/yearProgress';
import type { MenuLinkItem, PortalPayload } from '../types';

interface PortalViewProps {
  portal: PortalPayload;
  onOpenMenuLink: (item: MenuLinkItem) => void;
  onOpenCurrentLiveDoc: () => void;
  onOpenCredits?: () => void;
  onOpenShare?: () => void;
}

export function PortalView({
  portal,
  onOpenMenuLink,
  onOpenCurrentLiveDoc,
  onOpenCredits,
  onOpenShare,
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

  const [yearMode, setYearMode] = useState<YearProgressMode>('academic');
  const yearProgress = useMemo(() => getYearProgress(new Date(), yearMode), [yearMode]);

  const earned = portal.profile.earnedCredits ?? 0;
  const required = portal.profile.requiredCredits ?? 124;
  const remaining = Math.max(0, required - earned);
  const inProgress = portal.profile.inProgressCredits;
  const progress = Math.min(1, required > 0 ? earned / required : 0);
  const inProgressTotal =
    typeof inProgress === 'number' && inProgress > 0
      ? Math.min(1, required > 0 ? (earned + inProgress) / required : 0)
      : progress;
  const radius = 50;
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

      {/* Enlarged Profile + Animated Credits Ring + Year Progress Meter Card */}
      <div className="card dot-surface profile-hero-card">
        <div className="profile-hero-top">
          <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <span className="mono" style={{ fontSize: 12.5, color: 'var(--ink-muted)', letterSpacing: '0.04em' }}>
              {portal.profile.loginId}
            </span>
            {portal.profile.year && (
              <span className="tag mono" style={{ fontSize: 10.5, padding: '2px 9px' }}>
                {portal.profile.year}
              </span>
            )}
          </div>

          <div className="profile-name">{portal.profile.name}</div>

          {portal.profile.department && (
            <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 6 }}>
              {portal.profile.department}
            </div>
          )}

          {(portal.profile.gpa !== undefined || portal.profile.earnedCredits !== undefined) && (
            <div className="profile-stats-row">
              {portal.profile.gpa !== undefined && (
                <div>
                  <div className="profile-stat-value mono">{portal.profile.gpa.toFixed(2)}</div>
                  <div className="profile-stat-label">GPA</div>
                </div>
              )}
              {portal.profile.earnedCredits !== undefined && (
                <div>
                  <div className="profile-stat-value mono">
                    {earned}
                    <span style={{ fontSize: '0.62em', fontWeight: 500, color: 'var(--ink-muted)', marginLeft: 3 }}>
                      / {required}
                    </span>
                  </div>
                  <div className="profile-stat-label">修得単位</div>
                </div>
              )}
              {typeof inProgress === 'number' && inProgress > 0 && (
                <div>
                  <div className="profile-stat-value mono">
                    {inProgress}
                    <span style={{ fontSize: '0.62em', fontWeight: 500, color: 'var(--ink-muted)', marginLeft: 3 }}>
                      単位
                    </span>
                  </div>
                  <div className="profile-stat-label">履修中</div>
                </div>
              )}
              {portal.profile.earnedCredits !== undefined && (
                <div>
                  <div className="profile-stat-value mono">
                    {remaining}
                    <span style={{ fontSize: '0.62em', fontWeight: 500, color: 'var(--ink-muted)', marginLeft: 3 }}>
                      単位
                    </span>
                  </div>
                  <div className="profile-stat-label">卒業まであと</div>
                </div>
              )}
            </div>
          )}
        </div>

        {portal.profile.earnedCredits !== undefined && (
          <div
            aria-label={`卒業単位の達成率 ${Math.round(progress * 100)}%（修得 ${earned} / ${required}単位）`}
            className="profile-ring-wrap"
          >
            <svg width="100%" height="100%" viewBox="0 0 120 120" style={{ transform: 'rotate(-90deg)' }}>
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="var(--bg-muted)"
                strokeWidth="7.5"
              />
              {inProgressTotal > progress && (
                <motion.circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="var(--ink-faint)"
                  strokeWidth="7.5"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset: circumference * (1 - inProgressTotal) }}
                  transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                />
              )}
              <motion.circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="var(--ink)"
                strokeWidth="7.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: circumference * (1 - progress) }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              />
            </svg>
            <div style={{ position: 'absolute', textAlign: 'center', lineHeight: 1.1 }}>
              <div className="profile-ring-pct mono">
                {Math.round(progress * 100)}%
              </div>
              <div className="profile-ring-sub">卒業単位</div>
            </div>
          </div>
        )}
        </div>

        {/* Academic / Calendar Year Progress Meter */}
        <div className="year-meter">
          <div className="year-meter-head">
            <div className="year-meter-left">
              <span className="year-meter-title">{yearProgress.label}の進捗</span>
              <div className="year-meter-toggle" role="group" aria-label="進捗期間の切替">
                <button
                  type="button"
                  onClick={() => setYearMode('academic')}
                  className={`year-meter-toggle-btn ${yearMode === 'academic' ? 'active' : ''}`}
                >
                  年度
                </button>
                <button
                  type="button"
                  onClick={() => setYearMode('calendar')}
                  className={`year-meter-toggle-btn ${yearMode === 'calendar' ? 'active' : ''}`}
                >
                  1年
                </button>
              </div>
            </div>

            <div className="year-meter-right">
              <span className="year-meter-pct mono">{yearProgress.percent.toFixed(1)}%</span>
              <span className="year-meter-meta mono">
                残り {yearProgress.remainingDays}日（{yearProgress.elapsedDays}/{yearProgress.totalDays}日）
              </span>
            </div>
          </div>

          <div
            className="year-meter-track"
            role="progressbar"
            aria-label={`${yearProgress.label}の進捗`}
            aria-valuenow={yearProgress.percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <motion.div
              key={yearMode}
              className="year-meter-fill"
              initial={{ width: 0 }}
              animate={{ width: `${yearProgress.percent}%` }}
              transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>

          <div className="year-meter-ticks mono">
            {yearProgress.ticks.map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Credits & Grades Button + Official CCS Top Link */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {portal.mode === 'live' && onOpenCredits && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            onClick={onOpenCredits}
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
              <Award size={18} />
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>単位・成績の詳細を見る</div>
                <div style={{ fontSize: 11, color: 'var(--inverted-muted)', marginTop: 2 }}>
                  分野別単位・GPA・未修得必修を整理して表示
                </div>
              </div>
            </div>
            <ChevronRight size={16} />
          </motion.button>
        )}

        {portal.pageUrl && portal.mode === 'live' ? (
          <a
            href={portal.pageUrl}
            target="_blank"
            rel="noreferrer"
            className="card card-interactive"
            style={{
              padding: '14px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textAlign: 'left',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <FileCode2 size={17} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>本家 CCS トップページを開く</div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                  公式CCS2サイトをブラウザで開く
                </div>
              </div>
            </div>
            <ExternalLink size={15} color="var(--ink-muted)" />
          </a>
        ) : portal.cleanDocument ? (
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
        ) : null}

        {onOpenShare && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            onClick={onOpenShare}
            className="card card-interactive"
            style={{
              padding: '14px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textAlign: 'left',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <QrCode size={17} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>ネグを共有</div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                  QRコード・リンクでNEXGU（ネグ）を共有
                </div>
              </div>
            </div>
            <ChevronRight size={15} color="var(--ink-muted)" />
          </motion.button>
        )}
      </div>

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
                {items.map((item, idx) => {
                  const isCredits =
                    /KJ10008\.aspx/i.test(item.url || '') || /履修歴|成績/.test(item.label);
                  return (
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
                        {isCredits ? (
                          <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                        ) : (
                          <ExternalLink size={14} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                        )}
                      </motion.button>
                      {idx < items.length - 1 && (
                        <div className="hairline" style={{ margin: '0 12px', width: 'auto' }} />
                      )}
                    </div>
                  );
                })}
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
