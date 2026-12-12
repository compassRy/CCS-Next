import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Check, ExternalLink, Loader2, Send, X } from 'lucide-react';
import { BottomSheet } from './BottomSheet';

const CATEGORIES = ['機能リクエスト', 'デザイン・UI', '不具合報告', 'その他'] as const;

interface FeedbackSheetProps {
  open: boolean;
  onClose: () => void;
  currentTab: string;
  onSubmitted: (msg: string) => void;
}

export function FeedbackSheet({
  open,
  onClose,
  currentTab,
  onSubmitted,
}: FeedbackSheetProps) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('機能リクエスト');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleClose = () => {
    setError(null);
    setSent(false);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = message.trim();
    if (trimmed.length < 3) {
      setError('3文字以上で入力してください。');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          message: trimmed,
          context: currentTab,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || '送信に失敗しました。');
      }
      setMessage('');
      setSent(true);
      onSubmitted('改善案を送信しました。ありがとうございます！');
    } catch (err) {
      setError(err instanceof Error ? err.message : '送信に失敗しました。');
    } finally {
      setLoading(false);
    }
  };

  const issueUrl = `https://github.com/compassRy/CCS-Next/issues/new?title=${encodeURIComponent(
    `[${category}] `
  )}&body=${encodeURIComponent(message.trim())}`;

  return (
    <BottomSheet open={open} onClose={handleClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>改善案・要望を送る</h3>
          <button type="button" className="icon-btn" onClick={handleClose} aria-label="閉じる">
            <X size={16} />
          </button>
        </div>

        <div className="hairline" />

        {sent ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '12px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: 'var(--inverted-bg)',
                  color: 'var(--inverted-ink)',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                }}
              >
                <Check size={16} strokeWidth={2.5} />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>送信しました</div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  いただいた内容は今後の改善に活用します。
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => setSent(false)}
                className="btn-secondary"
              >
                続けて送る
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={handleClose}
                className="btn-primary"
              >
                閉じる
              </motion.button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field-group">
              <span className="field-label">カテゴリ</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <motion.button
                      key={cat}
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setCategory(cat)}
                      className={`tag ${active ? 'tag-solid' : ''}`}
                      style={{ padding: '6px 11px', fontSize: 12 }}
                    >
                      {cat}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="field-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="vibe-feedback-message" className="field-label">
                  内容
                </label>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {message.length} / 1000
                </span>
              </div>
              <textarea
                id="vibe-feedback-message"
                className="input-field"
                style={{
                  minHeight: 110,
                  height: 'auto',
                  padding: '12px 14px',
                  resize: 'vertical',
                  lineHeight: 1.6,
                  fontSize: 13.5,
                }}
                maxLength={1000}
                placeholder="例: 時間割にメモを残せるようにしてほしい など"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={loading}
              />
            </div>

            {error && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: 12,
                  border: '1px solid var(--ink)',
                  background: 'var(--bg-muted)',
                  fontSize: 12,
                }}
              >
                {error}
              </div>
            )}

            <motion.button
              type="submit"
              disabled={loading}
              whileTap={{ scale: 0.98 }}
              className="btn-primary"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="spin" />
                  <span>送信中...</span>
                </>
              ) : (
                <>
                  <Send size={15} />
                  <span>送信する</span>
                </>
              )}
            </motion.button>

            <a
              href={issueUrl}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                fontSize: 12,
                color: 'var(--ink-muted)',
                padding: '4px 0',
              }}
            >
              <span>GitHub Issues で直接送る</span>
              <ExternalLink size={12} />
            </a>
          </form>
        )}
      </div>
    </BottomSheet>
  );
}
