import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';

interface InstallAppSheetProps {
  open: boolean;
  isStandalone: boolean;
  hasNativePrompt: boolean;
  installing: boolean;
  defaultDontShowAgain: boolean;
  onTriggerNativeInstall: () => void;
  onDismiss: (dontShowAgain: boolean) => void;
}

export function InstallAppSheet({
  open,
  isStandalone,
  hasNativePrompt,
  installing,
  defaultDontShowAgain,
  onTriggerNativeInstall,
  onDismiss,
}: InstallAppSheetProps) {
  const [dontShowAgain, setDontShowAgain] = useState(defaultDontShowAgain);

  useEffect(() => {
    if (open) {
      setDontShowAgain(defaultDontShowAgain);
    }
  }, [open, defaultDontShowAgain]);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform = typeof navigator !== 'undefined' ? navigator.platform : '';
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  const isIos = /iPhone|iPad|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
  const isIosNonSafari = isIos && /CriOS|FxiOS|EdgiOS|Line|Instagram|FBAN|FBAV/i.test(ua);

  return (
    <BottomSheet open={open} onClose={() => onDismiss(dontShowAgain)}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="brand-cube" style={{ width: 40, height: 40, borderRadius: 12, fontSize: 15 }}>
              V.
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, letterSpacing: '-0.02em' }}>
                アプリとしてホーム画面に追加
              </h3>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                ブラウザの枠なしで1タップ起動できます
              </div>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={() => onDismiss(dontShowAgain)}
            aria-label="閉じる"
          >
            <X size={16} />
          </button>
        </div>

        <div className="hairline" />

        {isStandalone ? (
          <div
            className="card"
            style={{
              padding: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <CheckCircle2 size={18} />
            <span>すでにホーム画面からアプリとして起動しています。</span>
          </div>
        ) : hasNativePrompt ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            disabled={installing}
            onClick={onTriggerNativeInstall}
            className="btn-primary"
          >
            <Download size={16} />
            <span>{installing ? '追加中...' : 'ホーム画面に追加（インストール）'}</span>
          </motion.button>
        ) : isIos ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    background: 'var(--bg-muted)',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Share size={15} />
                </div>
                <div>
                  1. 画面下の <strong>共有ボタン</strong> をタップ
                </div>
              </div>

              <div className="hairline" />

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    background: 'var(--bg-muted)',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <PlusSquare size={15} />
                </div>
                <div>
                  2. <strong>「ホーム画面に追加」</strong> を選択
                </div>
              </div>

              <div className="hairline" />

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    background: 'var(--bg-muted)',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Check size={15} />
                </div>
                <div>
                  3. 右上の <strong>「追加」</strong> をタップして完了
                </div>
              </div>
            </div>

            {isIosNonSafari && (
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.5, padding: '0 4px' }}>
                ※ iPhone・iPad では Safari でこのページを開くとホーム画面に追加できます。
              </div>
            )}
          </div>
        ) : (
          <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
              <div
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 9,
                  background: 'var(--bg-muted)',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                }}
              >
                <MoreVertical size={15} />
              </div>
              <div>
                1. ブラウザ右上の <strong>メニュー（︙）</strong> をタップ
              </div>
            </div>

            <div className="hairline" />

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
              <div
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 9,
                  background: 'var(--bg-muted)',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                }}
              >
                <Smartphone size={15} />
              </div>
              <div>
                2. <strong>「アプリをインストール」</strong> または <strong>「ホーム画面に追加」</strong> を選択
              </div>
            </div>
          </div>
        )}

        {/* 二度と表示しない チェックボックス */}
        {!isStandalone && (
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
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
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
                border: `1.5px solid ${dontShowAgain ? 'var(--inverted-bg)' : 'var(--border-strong)'}`,
                background: dontShowAgain ? 'var(--inverted-bg)' : 'transparent',
                color: 'var(--inverted-ink)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
                transition: 'all 0.16s ease',
              }}
            >
              {dontShowAgain && <Check size={12} strokeWidth={2.8} />}
            </span>
            <span>二度と表示しない</span>
          </label>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => onDismiss(dontShowAgain)}
          className="btn-secondary"
        >
          <span>{isStandalone ? '閉じる' : 'あとで'}</span>
        </motion.button>
      </div>
    </BottomSheet>
  );
}
