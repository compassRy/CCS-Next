import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types';

interface LoginScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLogin: (loginId: string, password: string) => Promise<void>;
  onEnterDemo: () => void;
}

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!loginId.trim() || !password) {
      setError('学籍番号とパスワードを入力してください。');
      return;
    }
    setLoading(true);
    try {
      await onLogin(loginId.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ログインに失敗しました。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        padding: 'calc(12px + var(--safe-top)) 20px calc(24px + var(--safe-bottom))',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          onClick={onToggleTheme}
          className="icon-btn"
          aria-label="テーマ切替"
        >
          {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
        </button>
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          width: '100%',
          maxWidth: 360,
          margin: '0 auto',
          gap: 20,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, lineHeight: 1.3 }}>
            CCS ログイン
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--ink-secondary)' }}>
            学籍番号とパスワードでログインしてください。
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="card"
          style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: 18 }}
        >
          <div className="field-group">
            <label htmlFor="ccs-login-id" className="field-label">
              学籍番号
            </label>
            <input
              id="ccs-login-id"
              className="input-field tabular"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={128}
              placeholder="例: 30g0000"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              disabled={loading}
            />
          </div>

          <div className="field-group">
            <label htmlFor="ccs-password" className="field-label">
              パスワード
            </label>
            <div className="input-wrap">
              <input
                id="ccs-password"
                className="input-field"
                style={{ paddingRight: 44 }}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                maxLength={16}
                placeholder="パスワード"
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

          {error && (
            <div
              role="alert"
              className="badge-danger"
              style={{
                padding: '9px 12px',
                borderRadius: 8,
                fontSize: 12.5,
                fontWeight: 500,
                whiteSpace: 'normal',
                lineHeight: 1.5,
              }}
            >
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-primary">
            {loading ? (
              <>
                <Loader2 size={16} className="spin" />
                <span>ログイン中...</span>
              </>
            ) : (
              <span>ログイン</span>
            )}
          </button>

          <button type="button" onClick={onEnterDemo} className="btn-secondary">
            デモを見る
          </button>
        </form>

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 14,
            fontSize: 12.5,
            color: 'var(--ink-muted)',
          }}
        >
          <a
            href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Login/LC02101.aspx"
            target="_blank"
            rel="noreferrer"
          >
            IDを忘れた方
          </a>
          <span aria-hidden="true">|</span>
          <a
            href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Login/LC02102.aspx"
            target="_blank"
            rel="noreferrer"
          >
            パスワード再発行
          </a>
        </div>
      </div>
    </div>
  );
}
