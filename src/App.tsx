import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Home,
  LayoutGrid,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { DEMO_PORTAL_DATA } from './data/demoData';
import { LoginScreen } from './components/LoginScreen';
import { HomeView } from './components/HomeView';
import { TimetableView } from './components/TimetableView';
import { NoticesView } from './components/NoticesView';
import { PortalView } from './components/PortalView';
import {
  CourseDetailSheet,
  LiveReaderSheet,
  NoticeDetailSheet,
} from './components/DetailSheets';
import type {
  AppTab,
  CleanDocument,
  CourseItem,
  DayKey,
  MenuLinkItem,
  NoticeItem,
  PortalPayload,
  PostbackAction,
  ThemeMode,
} from './types';

function getTodayDayKey(): DayKey {
  const d = new Date().getDay();
  const map: Record<number, DayKey> = {
    0: 'sun',
    1: 'mon',
    2: 'tue',
    3: 'wed',
    4: 'thu',
    5: 'fri',
    6: 'sat',
  };
  return map[d] || 'mon';
}

function normalizeLivePayload(raw: Record<string, unknown>): PortalPayload {
  const profile = (raw.profile || {}) as PortalPayload['profile'];
  return {
    mode: 'live',
    pageUrl: typeof raw.pageUrl === 'string' ? raw.pageUrl : undefined,
    pageTitle: typeof raw.pageTitle === 'string' ? raw.pageTitle : 'CCS ポータル',
    fetchedAt: typeof raw.fetchedAt === 'string' ? raw.fetchedAt : new Date().toISOString(),
    profile: {
      loginId: profile.loginId || '',
      name: profile.name || profile.loginId || '学生',
      campus: profile.campus || '',
      department: profile.department || '',
      year: profile.year,
      gpa: profile.gpa,
      earnedCredits: profile.earnedCredits,
      inProgressCredits: profile.inProgressCredits,
      requiredCredits: profile.requiredCredits,
    },
    courses: Array.isArray(raw.courses) ? (raw.courses as PortalPayload['courses']) : [],
    alerts: Array.isArray(raw.alerts) ? (raw.alerts as PortalPayload['alerts']) : [],
    notices: Array.isArray(raw.notices) ? (raw.notices as PortalPayload['notices']) : [],
    assignments: Array.isArray(raw.assignments) ? (raw.assignments as PortalPayload['assignments']) : [],
    surveys: Array.isArray(raw.surveys) ? (raw.surveys as PortalPayload['surveys']) : [],
    menuLinks: Array.isArray(raw.menuLinks) ? (raw.menuLinks as PortalPayload['menuLinks']) : [],
    cleanDocument: (raw.cleanDocument as CleanDocument | null) || null,
  };
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('ccs-mono-theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [portal, setPortal] = useState<PortalPayload | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [selectedCourse, setSelectedCourse] = useState<CourseItem | null>(null);
  const [selectedNotice, setSelectedNotice] = useState<NoticeItem | null>(null);

  const [readerOpen, setReaderOpen] = useState(false);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerHistory, setReaderHistory] = useState<CleanDocument[]>([]);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ccs-mono-theme', theme);
    const metaTheme = document.getElementById('meta-theme-color');
    const metaApple = document.getElementById('meta-apple-status');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#111214' : '#ffffff');
    if (metaApple) metaApple.setAttribute('content', theme === 'dark' ? 'black-translucent' : 'default');
  }, [theme]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/session');
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.authenticated) {
          const homeRes = await fetch('/api/portal/home');
          if (homeRes.ok) {
            const homeData = await homeRes.json();
            if (active && homeData.portal) {
              setPortal(normalizeLivePayload(homeData.portal));
            }
          }
        }
      } catch {
        // Stay on login screen
      } finally {
        if (active) setCheckingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (loginId: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ loginId, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'ログインに失敗しました。');
    }
    setPortal(normalizeLivePayload(data.portal));
    setActiveTab('home');
  };

  const handleEnterDemo = () => {
    setPortal(structuredClone(DEMO_PORTAL_DATA));
    setActiveTab('home');
  };

  const handleLogout = async () => {
    if (portal?.mode === 'live') {
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    }
    setPortal(null);
    setSelectedCourse(null);
    setSelectedNotice(null);
    setReaderOpen(false);
    setReaderHistory([]);
    showToast('ログアウトしました');
  };

  const handleRefresh = async () => {
    if (!portal || refreshing) return;
    setRefreshing(true);
    try {
      if (portal.mode === 'live') {
        const res = await fetch('/api/portal/home');
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || '更新に失敗しました');
        }
        setPortal(normalizeLivePayload(data.portal));
        showToast('更新しました');
      } else {
        await new Promise((r) => setTimeout(r, 300));
        showToast('最新の状態です');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更新に失敗しました');
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggleAssignment = (id: string) => {
    setPortal((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        assignments: prev.assignments.map((a) =>
          a.id === id ? { ...a, completed: !a.completed } : a
        ),
      };
    });
  };

  const handleToggleSurvey = (id: string) => {
    setPortal((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        surveys: prev.surveys.map((s) =>
          s.id === id ? { ...s, completed: !s.completed } : s
        ),
      };
    });
  };

  const handleSelectNotice = (notice: NoticeItem) => {
    setSelectedNotice(notice);
    if (notice.unread) {
      setPortal((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          notices: prev.notices.map((n) => (n.id === notice.id ? { ...n, unread: false } : n)),
        };
      });
    }
  };

  const handleMarkAllRead = () => {
    setPortal((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notices: prev.notices.map((n) => ({ ...n, unread: false })),
      };
    });
    showToast('すべて既読にしました');
  };

  const handleOpenLiveLink = async (
    url?: string | null,
    postback?: PostbackAction | null
  ) => {
    if (!portal || portal.mode !== 'live') {
      showToast('ログイン後に開けます');
      return;
    }
    setReaderOpen(true);
    setReaderLoading(true);
    try {
      let res: Response;
      if (postback) {
        const currentUrl = readerHistory[readerHistory.length - 1]?.url || portal.pageUrl;
        res = await fetch('/api/portal/postback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventTarget: postback.eventTarget,
            eventArgument: postback.eventArgument,
            pageUrl: currentUrl,
          }),
        });
      } else if (url) {
        res = await fetch(`/api/portal/page?url=${encodeURIComponent(url)}`);
      } else {
        setReaderLoading(false);
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'ページの読み込みに失敗しました');
      }
      if (data.document) {
        setReaderHistory((prev) => [...prev, data.document as CleanDocument]);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '取得エラー');
      if (readerHistory.length === 0) setReaderOpen(false);
    } finally {
      setReaderLoading(false);
    }
  };

  const handleOpenMenuLink = (item: MenuLinkItem) => {
    if (portal?.mode === 'live') {
      handleOpenLiveLink(item.url, item.postback);
      return;
    }
    if (/時間割|シラバス|出席/.test(item.label)) {
      setActiveTab('timetable');
      return;
    }
    if (/休講|お知らせ/.test(item.label)) {
      setActiveTab('notices');
      return;
    }
    showToast(`「${item.label}」はログイン後に利用できます`);
  };

  const handleCopyDiagnostics = async () => {
    try {
      const res = await fetch('/api/portal/debug');
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.diagnostics) {
        throw new Error(data.error || '構造データの取得に失敗しました');
      }
      const text = JSON.stringify(data.diagnostics, null, 2);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast('構造データをコピーしました');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'コピーに失敗しました');
    }
  };

  const todayKey = getTodayDayKey();
  const unreadNoticeCount = portal ? portal.notices.filter((n) => n.unread).length : 0;
  const currentReaderDoc = readerHistory.length > 0 ? readerHistory[readerHistory.length - 1] : null;

  const navTabs: { id: AppTab; label: string; icon: typeof Home; hasBadge?: boolean }[] = [
    { id: 'home', label: 'ホーム', icon: Home },
    { id: 'timetable', label: '時間割', icon: CalendarDays },
    { id: 'notices', label: 'お知らせ', icon: Bell, hasBadge: unreadNoticeCount > 0 },
    { id: 'portal', label: 'メニュー', icon: LayoutGrid },
  ];

  const activeTitle = navTabs.find((t) => t.id === activeTab)?.label || 'ホーム';

  return (
    <div className="app-viewport">
      <div className="app-shell">
        {toast && (
          <div className="toast-banner" role="status">
            <span>{toast}</span>
          </div>
        )}

        {checkingSession ? (
          <div style={{ flex: 1, display: 'grid', placeItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--ink-muted)' }}>読み込み中...</span>
          </div>
        ) : !portal ? (
          <LoginScreen
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            onLogin={handleLogin}
            onEnterDemo={handleEnterDemo}
          />
        ) : (
          <>
            <header className="top-header">
              <div className="header-left">
                <h1 className="header-title">{activeTitle}</h1>
                {portal.mode === 'demo' && <span className="badge-neutral">デモ</span>}
              </div>

              <div className="header-actions">
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="icon-btn"
                  aria-label="更新"
                >
                  <RefreshCw size={17} className={refreshing ? 'spin' : ''} />
                </button>

                <button
                  type="button"
                  onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                  className="icon-btn"
                  aria-label="テーマ切替"
                >
                  {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
                </button>
              </div>
            </header>

            <main className="app-content">
              {activeTab === 'home' && (
                <HomeView
                  portal={portal}
                  todayKey={todayKey}
                  onSelectCourse={setSelectedCourse}
                  onSelectNotice={handleSelectNotice}
                  onToggleAssignment={handleToggleAssignment}
                  onToggleSurvey={handleToggleSurvey}
                  onJumpTab={setActiveTab}
                  onOpenLiveLink={handleOpenLiveLink}
                />
              )}

              {activeTab === 'timetable' && (
                <TimetableView
                  portal={portal}
                  initialDay={todayKey}
                  onSelectCourse={setSelectedCourse}
                  onOpenLiveLink={handleOpenLiveLink}
                  onCopyDiagnostics={handleCopyDiagnostics}
                />
              )}

              {activeTab === 'notices' && (
                <NoticesView
                  notices={portal.notices}
                  onSelectNotice={handleSelectNotice}
                  onMarkAllRead={handleMarkAllRead}
                />
              )}

              {activeTab === 'portal' && (
                <PortalView
                  portal={portal}
                  theme={theme}
                  onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                  onOpenMenuLink={handleOpenMenuLink}
                  onOpenCurrentLiveDoc={() => {
                    if (portal.cleanDocument) {
                      setReaderHistory([portal.cleanDocument]);
                      setReaderOpen(true);
                    }
                  }}
                  onCopyDiagnostics={handleCopyDiagnostics}
                  onLogout={handleLogout}
                />
              )}
            </main>

            <nav className="bottom-nav" aria-label="メインメニュー">
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`nav-item ${active ? 'active' : ''}`}
                  >
                    <Icon size={20} strokeWidth={active ? 2.2 : 1.75} />
                    <span className="nav-label">{tab.label}</span>
                    {tab.hasBadge && <span className="nav-badge" />}
                  </button>
                );
              })}
            </nav>

            <CourseDetailSheet
              course={selectedCourse}
              onClose={() => setSelectedCourse(null)}
              onNotify={showToast}
              onOpenLive={handleOpenLiveLink}
            />

            <NoticeDetailSheet
              notice={selectedNotice}
              onClose={() => setSelectedNotice(null)}
              onOpenLive={handleOpenLiveLink}
            />

            <LiveReaderSheet
              open={readerOpen}
              loading={readerLoading}
              document={currentReaderDoc}
              canGoBack={readerHistory.length > 1}
              onBack={() => setReaderHistory((prev) => prev.slice(0, -1))}
              onClose={() => {
                setReaderOpen(false);
                setReaderHistory([]);
              }}
              onNavigate={handleOpenLiveLink}
            />
          </>
        )}
      </div>
    </div>
  );
}

export default App;
