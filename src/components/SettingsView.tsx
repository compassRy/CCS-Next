import { motion } from 'framer-motion';
import {
  BellOff,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Globe,
  LogOut,
  MessageSquarePlus,
  Moon,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { PortalPayload, ThemeMode } from '../types';

interface SettingsViewProps {
  portal: PortalPayload;
  theme: ThemeMode;
  reducedMotion: boolean;
  isStandalone: boolean;
  canNativeInstall: boolean;
  installPromptDismissed: boolean;
  onToggleTheme: () => void;
  onToggleMotion: () => void;
  onOpenInstallGuide: () => void;
  onToggleInstallPromptAuto: () => void;
  onCopyDiagnostics?: () => void;
  onOpenFeedback?: () => void;
  onLogout: () => void;
}

export function SettingsView({
  portal,
  theme,
  reducedMotion,
  isStandalone,
  canNativeInstall,
  installPromptDismissed,
  onToggleTheme,
  onToggleMotion,
  onOpenInstallGuide,
  onToggleInstallPromptAuto,
  onCopyDiagnostics,
  onOpenFeedback,
  onLogout,
}: SettingsViewProps) {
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
                gap: 12,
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
              {portal.mode === 'demo' && (
                <span className="tag tag-solid mono" style={{ fontSize: 10 }}>
                  DEMO
                </span>
              )}
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={onLogout}
              className="btn-secondary"
            >
              {portal.mode === 'demo' ? <Sparkles size={15} /> : <LogOut size={15} />}
              <span>{portal.mode === 'demo' ? 'デモを終了してログイン画面へ' : 'ログアウト'}</span>
            </motion.button>
          </div>
        </section>
      </div>
    </motion.div>
  );
}
