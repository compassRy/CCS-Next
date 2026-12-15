import { motion } from 'framer-motion';
import {
  BellOff,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Globe,
  History,
  LogOut,
  MessageSquarePlus,
  Palette,
  QrCode,
  Sliders,
  Smartphone,
} from 'lucide-react';
import { CHANGELOG_ENTRIES } from '../data/changelog';
import { THEME_APPEARANCE_OPTIONS, THEME_COLOR_OPTIONS } from '../utils/theme';
import type { PortalPayload, ThemeAppearance, ThemeColorId } from '../types';

interface SettingsViewProps {
  portal: PortalPayload;
  themeColor: ThemeColorId;
  themeAppearance: ThemeAppearance;
  resolvedThemeLabel: string;
  autoPeriodLabel?: string;
  reducedMotion: boolean;
  isStandalone: boolean;
  canNativeInstall: boolean;
  installPromptDismissed: boolean;
  onSelectColor: (color: ThemeColorId) => void;
  onSelectAppearance: (appearance: ThemeAppearance) => void;
  onToggleMotion: () => void;
  onOpenInstallGuide: () => void;
  onToggleInstallPromptAuto: () => void;
  onCopyDiagnostics?: () => void;
  onOpenFeedback?: () => void;
  onOpenShare?: () => void;
  onOpenChangelog?: () => void;
  onLogout: () => void;
}

export function SettingsView({
  portal,
  themeColor,
  themeAppearance,
  resolvedThemeLabel,
  autoPeriodLabel,
  reducedMotion,
  isStandalone,
  canNativeInstall,
  installPromptDismissed,
  onSelectColor,
  onSelectAppearance,
  onToggleMotion,
  onOpenInstallGuide,
  onToggleInstallPromptAuto,
  onCopyDiagnostics,
  onOpenFeedback,
  onOpenShare,
  onOpenChangelog,
  onLogout,
}: SettingsViewProps) {
  const latestChangelog = CHANGELOG_ENTRIES[0];
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
    >
      <div>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
          設定
        </h2>
      </div>

      <div className="portal-grid">
        {/* 外観・表示 */}
        <section>
          <div className="section-header">
            <span className="section-title">外観・表示</span>
          </div>

          <div className="card" style={{ padding: 6 }}>
            <div style={{ padding: '12px 12px 4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                <Palette size={16} />
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>外観テーマ</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                    {themeAppearance === 'auto'
                      ? `オート（${autoPeriodLabel || ''}・${resolvedThemeLabel}）`
                      : resolvedThemeLabel}
                  </div>
                </div>
              </div>
            </div>

            {/* Color Picker */}
            <div className="theme-picker-grid">
              {THEME_COLOR_OPTIONS.map((opt) => {
                const active = themeColor === opt.id;
                return (
                  <motion.button
                    key={opt.id}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onSelectColor(opt.id)}
                    className={`theme-option-btn ${active ? 'active' : ''}`}
                    aria-pressed={active}
                  >
                    <span
                      className="theme-swatch"
                      style={{
                        background: `linear-gradient(135deg, ${opt.swatchLight} 50%, ${opt.swatchDark} 50%)`,
                      }}
                    />
                    <span style={{ minWidth: 0, fontSize: 13, fontWeight: 700 }}>{opt.label}</span>
                  </motion.button>
                );
              })}
            </div>

            {/* Light / Dark / Auto Toggle */}
            <div style={{ padding: '4px 12px 12px' }}>
              <div className="segmented" style={{ width: '100%' }}>
                {THEME_APPEARANCE_OPTIONS.map((opt) => {
                  const active = themeAppearance === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectAppearance(opt.id)}
                      className={`segmented-btn ${active ? 'active' : ''}`}
                      style={{
                        flex: 1,
                        fontSize: 12.5,
                        padding: '7px 8px',
                        background: active ? 'var(--inverted-bg)' : undefined,
                        color: active ? 'var(--inverted-ink)' : undefined,
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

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
                gap: 12,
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
          </div>
        </section>

        {/* アプリとして使う（PWA） */}
        <section>
          <div className="section-header">
            <span className="section-title">アプリとして使う</span>
          </div>

          <div className="card" style={{ padding: 6 }}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={onOpenInstallGuide}
              style={{
                width: '100%',
                padding: '13px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}>
                {canNativeInstall ? <Download size={16} /> : <Smartphone size={16} />}
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>ホーム画面に追加（アプリ化）</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                    {isStandalone
                      ? '現在アプリとして起動しています'
                      : 'スマホのホーム画面から1タップで起動できます'}
                  </div>
                </div>
              </div>
              <span className={`tag ${isStandalone ? 'tag-solid' : ''}`} style={{ fontSize: 10 }}>
                {isStandalone ? '導入済み' : canNativeInstall ? '追加する' : '手順を見る'}
              </span>
            </motion.button>

            <div className="hairline" style={{ margin: '0 12px', width: 'auto' }} />

            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={onToggleInstallPromptAuto}
              style={{
                width: '100%',
                padding: '13px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}>
                <BellOff size={16} />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>ダウンロード案内の自動表示</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                    {installPromptDismissed
                      ? 'オフ（今後は自動で表示されません）'
                      : 'オン（スマホブラウザアクセス時に案内を表示）'}
                  </div>
                </div>
              </div>
              <span className={`tag mono ${!installPromptDismissed ? 'tag-solid' : ''}`} style={{ fontSize: 10 }}>
                {installPromptDismissed ? 'OFF' : 'ON'}
              </span>
            </motion.button>
          </div>
        </section>

        {/* 共有・アップデート情報 */}
        <section>
          <div className="section-header">
            <span className="section-title">NEXGU（ネグ）について</span>
          </div>

          <div className="card" style={{ padding: 6 }}>
            {onOpenShare && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={onOpenShare}
                style={{
                  width: '100%',
                  padding: '13px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}>
                  <QrCode size={16} />
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>ネグを共有</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      QRコード・URLリンクでシェア
                    </div>
                  </div>
                </div>
                <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
              </motion.button>
            )}

            {onOpenChangelog && (
              <>
                {onOpenShare && <div className="hairline" style={{ margin: '0 12px', width: 'auto' }} />}
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={onOpenChangelog}
                  style={{
                    width: '100%',
                    padding: '13px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}>
                    <History size={16} />
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>アップデート内容</div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {latestChangelog
                          ? `最終更新 ${latestChangelog.date} · ${latestChangelog.version}`
                          : '更新履歴を確認'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                </motion.button>
              </>
            )}
          </div>
        </section>

        {/* サポート・外部リンク */}
        <section>
          <div className="section-header">
            <span className="section-title">サポート・公式ポータル</span>
          </div>

          <div className="card" style={{ padding: 6 }}>
            {onOpenFeedback && (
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
                  gap: 12,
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
            )}

            {onCopyDiagnostics && (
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
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}>
                    <Copy size={16} />
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>CCS 構造診断データをコピー</div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        表示崩れ解析用（パスワード等は含まれません）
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
                gap: 12,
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

        {/* アカウント */}
        <section>
          <div className="section-header">
            <span className="section-title">アカウント</span>
          </div>

          <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{portal.profile.name}</div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                  {portal.profile.loginId}
                  {portal.profile.year ? ` · ${portal.profile.year}` : ''}
                </div>
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={onLogout}
              className="btn-secondary"
            >
              <LogOut size={15} />
              <span>ログアウト</span>
            </motion.button>
          </div>
        </section>
      </div>
    </motion.div>
  );
}
