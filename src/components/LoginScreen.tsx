import { useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import type { ThemeMode } from '../types';

interface LoginScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLogin: (loginId: string, password: string) => Promise<void>;
  onEnterDemo: () => void;
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.06, delayChildren: 0.05 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 320, damping: 28 },
  },
};

export function LoginScreen({
  theme,
  onToggleTheme,
  onLogin,
  onEnterDemo,
}: LoginScreenProps) {
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!loginId.trim() || !password) {
      setError('ログインIDとパスワードを入力してください。');
      setShakeCount((c) => c + 1);
      return;
    }
    setLoading(true);
    try {
      await onLogin(loginId.trim(), password);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ログインに失敗しました。';
      setError(msg);
      setShakeCount((c) => c + 1);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: 0,
        height: '100%',
        flex: 1,
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 'calc(18px + var(--safe-top)) 24px calc(24px + var(--safe-bottom))',
      }}
      className="dot-surface"
    >
      {/* Top Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="pulse-dot" />
          <span className="mono" style={{ fontSize: 11, letterSpacing: '0.1em', color: 'var(--ink-secondary)' }}>
            NGU / CCS2
          </span>
        </div>

        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={onToggleTheme}
          className="icon-btn"
          aria-label="テーマ切替"
          type="button"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ rotate: -65, opacity: 0, scale: 0.6 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: 65, opacity: 0, scale: 0.6 }}
              transition={{ duration: 0.22 }}
              style={{ display: 'grid', placeItems: 'center' }}
            >
              {theme === 'light' ? <Moon size={16} strokeWidth={1.9} /> : <Sun size={16} strokeWidth={1.9} />}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </div>

      {/* Main Editorial Header & Form */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        style={{ display: 'flex', flexDirection: 'column', gap: 24, margin: '28px 0' }}
      >
        <motion.div variants={itemVariants} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <motion.div
            initial={{ scale: 0.85, rotate: -6 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            style={{
              width: 56,
              height: 56,
              borderRadius: 18,
              background: 'var(--inverted-bg)',
              color: 'var(--inverted-ink)',
              display: 'grid',
              placeItems: 'center',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
              <path
                d="M10 11.5C10 8.46 12.46 6 15.5 6H24V10H15.5C14.67 10 14 10.67 14 11.5V20.5C14 21.33 14.67 22 15.5 22H24V26H15.5C12.46 26 10 23.54 10 20.5V11.5Z"
                fill="currentColor"
              />
              <circle cx="22" cy="16" r="2.6" fill="currentColor" />
            </svg>
          </motion.div>

          <div>
            <h1
              style={{
                margin: 0,
                fontSize: 30,
                fontWeight: 700,
                letterSpacing: '-0.03em',
                lineHeight: 1.15,
              }}
            >
              CCS MONO
            </h1>
            <p
              style={{
                margin: '8px 0 0',
                fontSize: 13,
                color: 'var(--ink-secondary)',
                lineHeight: 1.6,
              }}
            >
              名古屋学院大学 キャンパスコミュニケーションサービスのための
              ミニマルモバイルクライアント。
            </p>
          </div>
        </motion.div>

        <motion.form
          key={shakeCount}
          variants={itemVariants}
          animate={shakeCount > 0 ? { x: [0, -7, 7, -5, 5, 0] } : undefined}
          transition={{ duration: 0.35 }}
          onSubmit={handleSubmit}
          className="card"
          style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: 20 }}
        >
          <div className="field-group">
            <label htmlFor="ccs-login-id" className="field-label">
              Login ID / 学籍番号
            </label>
            <input
              id="ccs-login-id"
              className="input-field mono"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={128}
              placeholder="ユーザーIDを入力"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              disabled={loading}
            />
          </div>

          <div className="field-group">
            <label htmlFor="ccs-password" className="field-label">
              Password
            </label>
            <div className="input-wrap">
              <input
                id="ccs-password"
                className="input-field"
                style={{ paddingRight: 46 }}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                maxLength={16}
                placeholder="パスワードを入力"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
              <button
                type="button"
                className="input-icon-right"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'パスワードを隠す' : 'パスワードを表示'}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                style={{
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: '1px solid var(--ink)',
                    background: 'var(--bg-muted)',
                    fontSize: 12,
                    lineHeight: 1.5,
                  }}
                >
                  <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{error}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="submit"
            disabled={loading}
            whileTap={{ scale: 0.98 }}
            className="btn-primary"
            style={{ marginTop: 4 }}
          >
            {loading ? (
              <>
                <Loader2 size={17} className="spin" />
                <span>CCS2へ接続中...</span>
              </>
            ) : (
              <>
                <span>CCS2 にログイン</span>
                <ArrowRight size={16} />
              </>
            )}
          </motion.button>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 11,
              color: 'var(--ink-muted)',
            }}
          >
            <div className="hairline" />
            <span className="mono" style={{ whiteSpace: 'nowrap' }}>OR</span>
            <div className="hairline" />
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={onEnterDemo}
            className="btn-secondary"
          >
            <Sparkles size={15} />
            <span>デモモードでUIを体験する</span>
          </motion.button>
        </motion.form>

        {/* Security Note & Official Recovery Links */}
        <motion.div variants={itemVariants} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              fontSize: 11,
              color: 'var(--ink-muted)',
              padding: '0 4px',
            }}
          >
            <ShieldCheck size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              認証情報は公式 <span className="mono">ccs2.ngu.ac.jp</span> のみへ送信され、
              ディスク保存やログ記録は行いません。
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: 16,
              flexWrap: 'wrap',
              fontSize: 12,
              color: 'var(--ink-secondary)',
            }}
          >
            <a
              href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Login/LC02101.aspx"
              target="_blank"
              rel="noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <span>IDを忘れた方</span>
              <ExternalLink size={11} />
            </a>
            <span style={{ color: 'var(--ink-faint)' }}>|</span>
            <a
              href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Login/LC02102.aspx"
              target="_blank"
              rel="noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <span>パスワード再発行</span>
              <ExternalLink size={11} />
            </a>
          </div>
        </motion.div>
      </motion.div>

      <footer
        className="mono"
        style={{
          textAlign: 'center',
          fontSize: 10,
          letterSpacing: '0.08em',
          color: 'var(--ink-muted)',
        }}
      >
        UNOFFICIAL MINIMAL CLIENT · NGU CCS2
      </footer>
    </div>
  );
}
