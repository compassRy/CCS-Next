import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  Bell,
  CalendarDays,
  Home,
  LayoutGrid,
  LogOut,
  Mail,
  MessageSquarePlus,
  Moon,
  RefreshCw,
  Settings,
  Sun,
} from 'lucide-react';
import {
  DEMO_MESSAGES,
  DEMO_MESSAGE_DETAILS,
  DEMO_PORTAL_DATA,
  buildDemoCourseDetail,
} from './data/demoData';
import { LoginScreen } from './components/LoginScreen';
import { HomeView } from './components/HomeView';
import { TimetableView } from './components/TimetableView';
import { CoursePageView } from './components/CoursePageView';
import { MessagesView } from './components/MessagesView';
import { NoticesView } from './components/NoticesView';
import { PortalView } from './components/PortalView';
import { SettingsView } from './components/SettingsView';
import { InstallAppSheet } from './components/InstallAppSheet';
import { FeedbackSheet } from './components/FeedbackSheet';
import { MessageDetailSheet } from './components/MessageDetailSheet';
import {
  LiveReaderSheet,
  NoticeDetailSheet,
} from './components/DetailSheets';
import type {
  AppTab,
  CcsMessageDetail,
  CcsMessageItem,
  CcsMessageListData,
  CleanDocument,
  CourseDetailData,
  CourseItem,
  DayKey,
  MenuLinkItem,
  MessageFolder,
  NoticeItem,
  PortalPayload,
  PostbackAction,
  ThemeMode,
} from './types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INSTALL_DISMISSED_KEY = 'vibe-ccs-install-dismissed';

function checkStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(display-mode: standalone)').matches) return true;
  return Boolean((window.navigator as { standalone?: boolean }).standalone);
}

function buildDemoMessageList(items: CcsMessageItem[], folder: MessageFolder): CcsMessageListData {
  const counts = {
    all: items.filter((m) => m.unread).length,
    jugyou: items.filter((m) => m.unread && m.category === '授業連絡').length,
    hitudoku: items.filter((m) => m.unread && m.category === '必読情報').length,
    soudan: items.filter((m) => m.unread && m.kind === 'inquiry').length,
    reply: 0,
  };
  const filtered = items.filter((m) => {
    if (folder === 'all') return true;
    if (folder === 'jugyou') return m.category === '授業連絡';
    if (folder === 'hitudoku') return m.category === '必読情報';
    if (folder === 'soudan') return m.kind === 'inquiry';
    return false;
  });
  return {
    folder,
    page: 1,
    totalPages: 1,
    hasPrev: false,
    hasNext: false,
    counts,
    messages: filtered,
    composeUrl: null,
  };
}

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
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    return localStorage.getItem('ccs-mono-motion') === 'calm';
  });

  const [portal, setPortal] = useState<PortalPayload | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [activeCourse, setActiveCourse] = useState<CourseItem | null>(null);
  const [courseDetailCache, setCourseDetailCache] = useState<Record<string, CourseDetailData>>({});
  const [courseDetailLoading, setCourseDetailLoading] = useState(false);
  const [courseDetailError, setCourseDetailError] = useState<string | null>(null);
  const [selectedNotice, setSelectedNotice] = useState<NoticeItem | null>(null);

  // Live CCS2 Reader sheet state
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerHistory, setReaderHistory] = useState<CleanDocument[]>([]);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false
  );

  // PWA Install Prompt state
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => checkStandaloneMode());
  const [installDismissedPermanent, setInstallDismissedPermanent] = useState<boolean>(() => {
    try {
      return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [installDismissedSession, setInstallDismissedSession] = useState(false);
  const [installSheetOpen, setInstallSheetOpen] = useState(false);
  const [installingApp, setInstallingApp] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsStandalone(true);
      setDeferredInstallPrompt(null);
      setInstallSheetOpen(false);
      showToast('ホーム画面に追加しました');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [showToast]);

  useEffect(() => {
    if (!portal || isStandalone || installDismissedPermanent || installDismissedSession) return;
    const ua = navigator.userAgent || '';
    const isMobile =
      window.innerWidth < 768 ||
      /iPhone|iPad|iPod|Android/i.test(ua) ||
      Boolean(deferredInstallPrompt);
    if (!isMobile) return;

    const timer = window.setTimeout(() => {
      setInstallSheetOpen(true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [portal, isStandalone, installDismissedPermanent, installDismissedSession, deferredInstallPrompt]);

  // CCS Messages state
  const [messageFolder, setMessageFolder] = useState<MessageFolder>('all');
  const [messagePage, setMessagePage] = useState(1);
  const [messagesCache, setMessagesCache] = useState<Record<string, CcsMessageListData>>({});
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [demoMessages, setDemoMessages] = useState<CcsMessageItem[]>(() => structuredClone(DEMO_MESSAGES));

  // Message Detail sheet state
  const [messageDetailOpen, setMessageDetailOpen] = useState(false);
  const [messageDetailLoading, setMessageDetailLoading] = useState(false);
  const [messageDetailError, setMessageDetailError] = useState<string | null>(null);
  const [selectedMessagePreview, setSelectedMessagePreview] = useState<CcsMessageItem | null>(null);
  const [messageDetail, setMessageDetail] = useState<CcsMessageDetail | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // Sync theme attribute & mobile browser theme-color
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ccs-mono-theme', theme);
    const metaTheme = document.getElementById('meta-theme-color');
    const metaApple = document.getElementById('meta-apple-status');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#050506' : '#ffffff');
    if (metaApple) metaApple.setAttribute('content', theme === 'dark' ? 'black-translucent' : 'default');
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('ccs-mono-motion', reducedMotion ? 'calm' : 'dynamic');
  }, [reducedMotion]);

  // Check if a live CCS2 server session already exists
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
        // Offline or static preview — stay on login screen
      } finally {
        if (active) setCheckingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadMessages = useCallback(
    async (folder: MessageFolder, page: number, options: { force?: boolean; silent?: boolean } = {}) => {
      if (!portal || portal.mode !== 'live') return;
      const key = `${folder}:${page}`;
      if (!options.force && messagesCache[key]) return;
      if (!options.silent) {
        setMessagesLoading(true);
        setMessagesError(null);
      }
      try {
        const res = await fetch(`/api/messages?folder=${encodeURIComponent(folder)}&page=${page}`);
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.data) {
          throw new Error(json.error || 'メッセージ一覧の取得に失敗しました。');
        }
        setMessagesCache((prev) => ({
          ...prev,
          [key]: json.data as CcsMessageListData,
        }));
      } catch (err) {
        if (!options.silent) {
          setMessagesError(err instanceof Error ? err.message : 'メッセージの読み込みに失敗しました。');
        }
      } finally {
        if (!options.silent) {
          setMessagesLoading(false);
        }
      }
    },
    [portal, messagesCache]
  );

  useEffect(() => {
    if (portal?.mode === 'live') {
      void loadMessages('all', 1, { silent: true });
    }
  }, [portal?.mode, portal?.fetchedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (portal?.mode === 'live' && activeTab === 'messages') {
      void loadMessages(messageFolder, messagePage);
    }
  }, [portal?.mode, activeTab, messageFolder, messagePage]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadCourseDetail = useCallback(
    async (course: CourseItem, force = false) => {
      if (!portal || portal.mode !== 'live' || !course.url) return;
      if (!force && courseDetailCache[course.url]) return;
      setCourseDetailLoading(true);
      setCourseDetailError(null);
      try {
        const res = await fetch(`/api/courses/detail?url=${encodeURIComponent(course.url)}`);
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.detail) {
          throw new Error(json.error || '授業ページの取得に失敗しました。');
        }
        setCourseDetailCache((prev) => ({
          ...prev,
          [course.url!]: json.detail as CourseDetailData,
        }));
      } catch (err) {
        setCourseDetailError(err instanceof Error ? err.message : '授業ページの読み込みに失敗しました。');
      } finally {
        setCourseDetailLoading(false);
      }
    },
    [portal, courseDetailCache]
  );

  const handleOpenCourse = useCallback(
    (course: CourseItem) => {
      setActiveCourse(course);
      setCourseDetailError(null);
      document.querySelector('.app-content')?.scrollTo({ top: 0 });
      if (portal?.mode === 'live' && course.url) {
        void loadCourseDetail(course);
      }
    },
    [portal?.mode, loadCourseDetail]
  );

  const handleLogin = async (loginId: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ loginId, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'CCSへのログインに失敗しました。');
    }
    setActiveCourse(null);
    setCourseDetailCache({});
    setMessagesCache({});
    setMessageFolder('all');
    setMessagePage(1);
    setPortal(normalizeLivePayload(data.portal));
    setActiveTab('home');
    showToast('CCSに接続しました');
  };

  const handleEnterDemo = () => {
    setActiveCourse(null);
    setCourseDetailCache({});
    setDemoMessages(structuredClone(DEMO_MESSAGES));
    setMessagesCache({});
    setMessageFolder('all');
    setMessagePage(1);
    setPortal(structuredClone(DEMO_PORTAL_DATA));
    setActiveTab('home');
    showToast('デモモードで起動しました');
  };

  const handleLogout = async () => {
    if (portal?.mode === 'live') {
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    }
    setPortal(null);
    setActiveCourse(null);
    setCourseDetailCache({});
    setSelectedNotice(null);
    setReaderOpen(false);
    setReaderHistory([]);
    setMessagesCache({});
    setMessageDetailOpen(false);
    setSelectedMessagePreview(null);
    setMessageDetail(null);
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
        setCourseDetailCache({});
        if (activeCourse?.url) {
          void loadCourseDetail(activeCourse, true);
        }
        setMessagesCache({});
        void loadMessages(messageFolder, messagePage, { force: true, silent: true });
        if (messageFolder !== 'all' || messagePage !== 1) {
          void loadMessages('all', 1, { force: true, silent: true });
        }
        showToast('CCSの最新情報を取得しました');
      } else {
        await new Promise((r) => setTimeout(r, 450));
        showToast('最新状態です（デモモード）');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更新エラー');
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

  const markMessageReadLocally = useCallback((msg: CcsMessageItem) => {
    if (!msg.unread) return;
    setMessagesCache((prev) => {
      const next: Record<string, CcsMessageListData> = {};
      for (const [k, list] of Object.entries(prev)) {
        const decrementedCounts = {
          ...list.counts,
          all: Math.max(0, list.counts.all - 1),
          jugyou:
            msg.category === '授業連絡' ? Math.max(0, list.counts.jugyou - 1) : list.counts.jugyou,
          hitudoku:
            msg.category === '必読情報' ? Math.max(0, list.counts.hitudoku - 1) : list.counts.hitudoku,
          soudan:
            msg.kind === 'inquiry' ? Math.max(0, list.counts.soudan - 1) : list.counts.soudan,
        };
        next[k] = {
          ...list,
          counts: decrementedCounts,
          messages: list.messages.map((item) =>
            item.id === msg.id || (msg.url && item.url === msg.url)
              ? { ...item, unread: false, statusText: item.statusText === '未読' ? '' : item.statusText }
              : item
          ),
        };
      }
      return next;
    });
  }, []);

  const fetchMessageDetailByUrl = useCallback(
    async (url: string, previewMsg?: CcsMessageItem, openSheet = true) => {
      setMessageDetailOpen(openSheet);
      setMessageDetailLoading(true);
      setMessageDetailError(null);
      setMessageDetail(null);
      try {
        const res = await fetch(`/api/messages/detail?url=${encodeURIComponent(url)}`);
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.detail) {
          throw new Error(json.error || 'メッセージの取得に失敗しました。');
        }
        setMessageDetail(json.detail as CcsMessageDetail);
        if (previewMsg) {
          markMessageReadLocally(previewMsg);
        }
      } catch (err) {
        setMessageDetailError(err instanceof Error ? err.message : '読み込みエラーが発生しました。');
      } finally {
        setMessageDetailLoading(false);
      }
    },
    [markMessageReadLocally]
  );

  const handleSelectMessage = (msg: CcsMessageItem) => {
    const inlineOnDesktop = isDesktop && activeTab === 'messages';
    setSelectedMessagePreview(msg);
    if (!portal || portal.mode !== 'live') {
      setMessageDetailOpen(!inlineOnDesktop);
      setMessageDetailLoading(false);
      setMessageDetailError(null);
      setMessageDetail(
        DEMO_MESSAGE_DETAILS[msg.id] || {
          kind: msg.kind,
          subject: msg.subject,
          sender: msg.sender,
          courseName: msg.courseName,
          sentAt: msg.date,
          deadline: msg.deadline,
          body: 'デモメッセージです。CCSログイン後に実際の本文を確認できます。',
          links: [],
          attachments: [],
          replies: [],
        }
      );
      if (msg.unread) {
        setDemoMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, unread: false, statusText: '' } : m))
        );
      }
      return;
    }

    if (!msg.url) {
      showToast('このメッセージのURLが取得できませんでした');
      return;
    }
    void fetchMessageDetailByUrl(msg.url, msg, !inlineOnDesktop);
  };

  const handleSelectNotice = (notice: NoticeItem) => {
    if (portal?.mode === 'live' && notice.url && /TP10011\.aspx|TP10121\.aspx/i.test(notice.url)) {
      const preview: CcsMessageItem = {
        id: notice.id,
        kind: /TP10121\.aspx/i.test(notice.url) ? 'inquiry' : 'message',
        category: notice.category === 'important' ? '必読情報' : '授業連絡',
        date: notice.date,
        sender: notice.sender,
        subject: notice.title,
        unread: notice.unread,
        url: notice.url,
      };
      setSelectedMessagePreview(preview);
      if (notice.unread) {
        setPortal((prev) =>
          prev
            ? { ...prev, notices: prev.notices.map((n) => (n.id === notice.id ? { ...n, unread: false } : n)) }
            : prev
        );
      }
      void fetchMessageDetailByUrl(notice.url, preview);
      return;
    }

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
      showToast('CCSログイン時に実ページを開けます');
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
    const targetUrl = item.url || '';
    if (/TP10001\.aspx|TP10002\.aspx|TP10003\.aspx/i.test(targetUrl) || /^(?:連絡BOX|CCSメッセージ|メッセージ)$/.test(item.label)) {
      if (/TP10002\.aspx/i.test(targetUrl)) setMessageFolder('soudan');
      else if (/TP10003\.aspx/i.test(targetUrl)) setMessageFolder('reply');
      else if (/jugyou=1/i.test(targetUrl)) setMessageFolder('jugyou');
      else if (/hitudoku=1/i.test(targetUrl)) setMessageFolder('hitudoku');
      else setMessageFolder('all');
      setMessagePage(1);
      setActiveTab('messages');
      return;
    }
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
    showToast(`「${item.label}」は実際のCCSログイン後に利用できます`);
  };

  const handleCopyDiagnostics = async () => {
    try {
      const res = await fetch('/api/portal/debug');
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.diagnostics) {
        throw new Error(data.error || '診断データの取得に失敗しました');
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
      showToast('構造診断データをコピーしました');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'コピーに失敗しました');
    }
  };

  const handleDismissInstallSheet = (dontShowAgain: boolean) => {
    setInstallSheetOpen(false);
    setInstallDismissedSession(true);
    if (dontShowAgain) {
      try {
        localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
      } catch {
        // Ignore storage quota/mode error
      }
      setInstallDismissedPermanent(true);
    }
  };

  const handleToggleInstallPromptAuto = () => {
    const nextDismissed = !installDismissedPermanent;
    setInstallDismissedPermanent(nextDismissed);
    try {
      if (nextDismissed) {
        localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
      } else {
        localStorage.removeItem(INSTALL_DISMISSED_KEY);
        setInstallDismissedSession(false);
      }
    } catch {
      // Ignore storage error
    }
    showToast(
      nextDismissed
        ? 'ダウンロード案内の自動表示をオフにしました'
        : 'ダウンロード案内の自動表示をオンにしました'
    );
  };

  const handleTriggerNativeInstall = async () => {
    if (!deferredInstallPrompt || installingApp) return;
    setInstallingApp(true);
    try {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredInstallPrompt(null);
        setInstallSheetOpen(false);
      }
    } catch {
      showToast('ブラウザのメニューから「ホーム画面に追加」をお試しください');
    } finally {
      setInstallingApp(false);
    }
  };

  const todayKey = getTodayDayKey();
  const unreadNoticeCount = portal ? portal.notices.filter((n) => n.unread).length : 0;
  const currentReaderDoc = readerHistory.length > 0 ? readerHistory[readerHistory.length - 1] : null;

  const activeMessagesData: CcsMessageListData | null =
    portal?.mode === 'live'
      ? messagesCache[`${messageFolder}:${messagePage}`] || null
      : portal
        ? buildDemoMessageList(demoMessages, messageFolder)
        : null;

  const allMessagesData: CcsMessageListData | null =
    portal?.mode === 'live'
      ? messagesCache['all:1'] || activeMessagesData
      : portal
        ? buildDemoMessageList(demoMessages, 'all')
        : null;

  const messageUnreadCount = allMessagesData ? allMessagesData.counts.all : 0;
  const latestMessages = allMessagesData ? allMessagesData.messages : [];

  const navTabs: { id: AppTab; label: string; icon: typeof Home; hasBadge?: boolean; badgeCount?: number }[] = [
    { id: 'home', label: 'ホーム', icon: Home },
    { id: 'timetable', label: '時間割', icon: CalendarDays },
    { id: 'messages', label: 'メッセージ', icon: Mail, badgeCount: messageUnreadCount },
    { id: 'notices', label: 'お知らせ', icon: Bell, hasBadge: unreadNoticeCount > 0 },
    { id: 'portal', label: 'メニュー', icon: LayoutGrid },
  ];

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      <div className="app-viewport">
        <div className="app-shell">
          {/* Global Toast */}
          <AnimatePresence>
            {toast && (
              <motion.div
                className="toast-banner"
                initial={{ opacity: 0, y: -18, x: '-50%', scale: 0.94 }}
                animate={{ opacity: 1, y: 0, x: '-50%', scale: 1 }}
                exit={{ opacity: 0, y: -12, x: '-50%', scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              >
                <span>{toast}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {checkingSession ? (
            <div style={{ flex: 1, display: 'grid', placeItems: 'center' }}>
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}
              >
                <div className="brand-cube" style={{ width: 44, height: 44, fontSize: 15, borderRadius: 14 }}>
                  V.
                </div>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', letterSpacing: '0.12em' }}>
                  Vibe CCS
                </span>
              </motion.div>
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
              {/* Desktop Left Sidebar (>= 1024px) */}
              <aside className="desktop-sidebar" aria-label="サイドナビゲーション">
                <div>
                  <div className="brand-mark" style={{ padding: '4px 6px' }}>
                    <div className="brand-cube">V.</div>
                    <div className="brand-titles">
                      <span className="brand-name">Vibe CCS</span>
                    </div>
                  </div>

                  <nav className="sidebar-nav">
                    {navTabs.map((tab) => {
                      const Icon = tab.icon;
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setActiveCourse(null);
                            setActiveTab(tab.id);
                          }}
                          className={`sidebar-nav-item ${active && !activeCourse ? 'active' : ''}`}
                        >
                          {active && !activeCourse && (
                            <motion.span
                              layoutId="desktop-nav-pill"
                              className="sidebar-nav-pill"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            />
                          )}
                          <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                          <span>{tab.label}</span>
                          {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 ? (
                            <span className="sidebar-badge">
                              {tab.badgeCount > 99 ? '99+' : tab.badgeCount}
                            </span>
                          ) : (
                            tab.hasBadge && <span className="sidebar-dot" />
                          )}
                        </button>
                      );
                    })}
                  </nav>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCourse(null);
                      setActiveTab('settings');
                    }}
                    className={`sidebar-nav-item ${activeTab === 'settings' && !activeCourse ? 'active' : ''}`}
                  >
                    {activeTab === 'settings' && !activeCourse && (
                      <motion.span
                        layoutId="desktop-nav-pill"
                        className="sidebar-nav-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      />
                    )}
                    <Settings size={18} strokeWidth={activeTab === 'settings' && !activeCourse ? 2.2 : 1.8} />
                    <span>設定</span>
                  </button>

                  <div className="card" style={{ padding: '12px 14px', background: 'var(--surface)' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {portal.profile.name}
                    </div>
                    <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                      {portal.profile.loginId}
                      {portal.profile.year ? ` · ${portal.profile.year}` : ''}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn-secondary"
                    style={{ height: 40, borderRadius: 12, fontSize: 12 }}
                  >
                    <LogOut size={14} />
                    <span>{portal.mode === 'demo' ? 'デモを終了' : 'ログアウト'}</span>
                  </button>
                </div>
              </aside>

              {/* Main Workspace Column */}
              <div className="app-main-col">
                {/* Sticky Glassmorphic Top Header */}
                <header className="top-header">
                  <div className="brand-mark top-header-brand">
                    <div className="brand-cube">V.</div>
                    <div className="brand-titles">
                      <span className="brand-name">Vibe CCS</span>
                    </div>
                  </div>

                  <div className="top-header-context">
                    <span style={{ fontSize: 14, fontWeight: 700 }}>
                      {activeCourse
                        ? activeCourse.title
                        : activeTab === 'settings'
                          ? '設定'
                          : navTabs.find((t) => t.id === activeTab)?.label || 'Vibe CCS'}
                    </span>
                    {portal.profile.year && (
                      <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {portal.profile.year}
                      </span>
                    )}
                  </div>

                  <div className="header-actions">
                    {portal.mode === 'demo' && (
                      <span className="mode-pill">
                        DEMO
                      </span>
                    )}

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => {
                        setActiveCourse(null);
                        setActiveTab((prev) => (prev === 'settings' ? 'home' : 'settings'));
                      }}
                      className={`icon-btn mobile-settings-btn ${activeTab === 'settings' && !activeCourse ? 'active' : ''}`}
                      aria-label="設定"
                    >
                      <Settings size={15} />
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => setFeedbackOpen(true)}
                      className="icon-btn"
                      aria-label="改善案を送る"
                    >
                      <MessageSquarePlus size={15} />
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={handleRefresh}
                      className="icon-btn"
                      aria-label="最新情報に更新"
                    >
                      <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                      className="icon-btn"
                      aria-label="テーマ切替"
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.span
                          key={theme}
                          initial={{ rotate: -65, opacity: 0, scale: 0.6 }}
                          animate={{ rotate: 0, opacity: 1, scale: 1 }}
                          exit={{ rotate: 65, opacity: 0, scale: 0.6 }}
                          transition={{ duration: 0.2 }}
                          style={{ display: 'grid', placeItems: 'center' }}
                        >
                          {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
                        </motion.span>
                      </AnimatePresence>
                    </motion.button>
                  </div>
                </header>

                {/* Main View Area */}
                <main className="app-content">
                  <div className="app-content-inner">
                    <AnimatePresence mode="wait">
                      {activeCourse ? (
                        <CoursePageView
                          key={`course-${activeCourse.id}`}
                          course={activeCourse}
                          detail={
                            portal.mode === 'live'
                              ? (activeCourse.url ? courseDetailCache[activeCourse.url] || null : null)
                              : buildDemoCourseDetail(activeCourse)
                          }
                          loading={courseDetailLoading}
                          error={courseDetailError}
                          isLive={portal.mode === 'live'}
                          onBack={() => setActiveCourse(null)}
                          onRefresh={() => {
                            if (portal.mode === 'live' && activeCourse.url) {
                              void loadCourseDetail(activeCourse, true);
                            } else {
                              showToast('最新状態です（デモモード）');
                            }
                          }}
                          onNotify={showToast}
                          onOpenLiveLink={handleOpenLiveLink}
                        />
                      ) : activeTab === 'home' ? (
                        <motion.div
                          key="tab-home"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.2 }}
                        >
                          <HomeView
                            portal={portal}
                            todayKey={todayKey}
                            messageUnreadCount={messageUnreadCount}
                            latestMessages={latestMessages}
                            onSelectCourse={handleOpenCourse}
                            onSelectNotice={handleSelectNotice}
                            onSelectMessage={handleSelectMessage}
                            onToggleAssignment={handleToggleAssignment}
                            onToggleSurvey={handleToggleSurvey}
                            onJumpTab={setActiveTab}
                            onOpenLiveLink={handleOpenLiveLink}
                          />
                        </motion.div>
                      ) : activeTab === 'timetable' ? (
                        <motion.div
                          key="tab-timetable"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.2 }}
                        >
                          <TimetableView
                            portal={portal}
                            initialDay={todayKey}
                            onSelectCourse={handleOpenCourse}
                            onOpenLiveLink={handleOpenLiveLink}
                            onCopyDiagnostics={handleCopyDiagnostics}
                          />
                        </motion.div>
                      ) : activeTab === 'messages' ? (
                        <motion.div
                          key="tab-messages"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.2 }}
                        >
                          <MessagesView
                            folder={messageFolder}
                            page={messagePage}
                            data={activeMessagesData}
                            loading={messagesLoading}
                            error={messagesError}
                            isLive={portal.mode === 'live'}
                            onChangeFolder={(nextFolder) => {
                              setMessageFolder(nextFolder);
                              setMessagePage(1);
                              setMessagesError(null);
                            }}
                            onChangePage={(nextPage) => {
                              setMessagePage(nextPage);
                              setMessagesError(null);
                            }}
                            onRefresh={() => {
                              if (portal.mode === 'live') {
                                void loadMessages(messageFolder, messagePage, { force: true });
                              } else {
                                showToast('最新状態です（デモモード）');
                              }
                            }}
                            onSelectMessage={handleSelectMessage}
                            selectedMessageId={selectedMessagePreview?.id || null}
                            detailLoading={messageDetailLoading}
                            detail={messageDetail}
                            detailPreview={selectedMessagePreview}
                            detailError={messageDetailError}
                            onCloseDetail={() => setMessageDetailOpen(false)}
                            onRetryDetail={() => {
                              if (selectedMessagePreview?.url) {
                                void fetchMessageDetailByUrl(
                                  selectedMessagePreview.url,
                                  selectedMessagePreview,
                                  !(isDesktop && activeTab === 'messages')
                                );
                              }
                            }}
                            onNotify={showToast}
                            onOpenLiveLink={handleOpenLiveLink}
                          />
                        </motion.div>
                      ) : activeTab === 'notices' ? (
                        <motion.div
                          key="tab-notices"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.2 }}
                        >
                          <NoticesView
                            notices={portal.notices}
                            onSelectNotice={handleSelectNotice}
                            onMarkAllRead={handleMarkAllRead}
                          />
                        </motion.div>
                      ) : activeTab === 'portal' ? (
                        <motion.div
                          key="tab-portal"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.2 }}
                        >
                          <PortalView
                            portal={portal}
                            onOpenMenuLink={handleOpenMenuLink}
                            onOpenCurrentLiveDoc={() => {
                              if (portal.cleanDocument) {
                                setReaderHistory([portal.cleanDocument]);
                                setReaderOpen(true);
                              }
                            }}
                          />
                        </motion.div>
                      ) : (
                        <motion.div
                          key="tab-settings"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.2 }}
                        >
                          <SettingsView
                            portal={portal}
                            theme={theme}
                            reducedMotion={reducedMotion}
                            isStandalone={isStandalone}
                            canNativeInstall={Boolean(deferredInstallPrompt)}
                            installPromptDismissed={installDismissedPermanent}
                            onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                            onToggleMotion={() => setReducedMotion((v) => !v)}
                            onOpenInstallGuide={() => setInstallSheetOpen(true)}
                            onToggleInstallPromptAuto={handleToggleInstallPromptAuto}
                            onCopyDiagnostics={handleCopyDiagnostics}
                            onOpenFeedback={() => setFeedbackOpen(true)}
                            onLogout={handleLogout}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </main>

                {/* Floating Pill Bottom Navigation (Mobile & Tablet) */}
                <div className="bottom-nav-wrap">
                  <nav className="bottom-nav" aria-label="メインナビゲーション">
                    {navTabs.map((tab) => {
                      const Icon = tab.icon;
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setActiveCourse(null);
                            setActiveTab(tab.id);
                          }}
                          className={`nav-item ${active && !activeCourse ? 'active' : ''}`}
                        >
                          {active && !activeCourse && (
                            <motion.span
                              layoutId="bottom-nav-pill"
                              className="nav-active-pill"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            />
                          )}
                          <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                          <span className="nav-label">{tab.label}</span>
                          {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 ? (
                            <span className="nav-badge-count">
                              {tab.badgeCount > 99 ? '99+' : tab.badgeCount}
                            </span>
                          ) : (
                            tab.hasBadge && <span className="nav-badge" />
                          )}
                        </button>
                      );
                    })}
                  </nav>
                </div>
              </div>

              {/* Detail Bottom Sheets / Modals */}
              <NoticeDetailSheet
                notice={selectedNotice}
                onClose={() => setSelectedNotice(null)}
                onOpenLive={handleOpenLiveLink}
              />

              <MessageDetailSheet
                open={messageDetailOpen}
                loading={messageDetailLoading}
                detail={messageDetail}
                preview={selectedMessagePreview}
                error={messageDetailError}
                isLive={portal.mode === 'live'}
                onClose={() => setMessageDetailOpen(false)}
                onRetry={() => {
                  if (selectedMessagePreview?.url) {
                    void fetchMessageDetailByUrl(
                      selectedMessagePreview.url,
                      selectedMessagePreview,
                      true
                    );
                  }
                }}
                onNotify={showToast}
                onOpenLiveLink={handleOpenLiveLink}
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

              <FeedbackSheet
                open={feedbackOpen}
                onClose={() => setFeedbackOpen(false)}
                currentTab={activeTab}
                onSubmitted={showToast}
              />

              <InstallAppSheet
                open={installSheetOpen}
                isStandalone={isStandalone}
                hasNativePrompt={Boolean(deferredInstallPrompt)}
                installing={installingApp}
                defaultDontShowAgain={installDismissedPermanent}
                onTriggerNativeInstall={handleTriggerNativeInstall}
                onDismiss={handleDismissInstallSheet}
              />
            </>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}

export default App;
