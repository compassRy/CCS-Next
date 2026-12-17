import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowDown,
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
import { isDirectCcsSubmissionUrl, isSyllabusUrl } from './utils/ccsLinks';
import {
  buildSkippedEntryKey,
  loadSkippedEntries,
  loadTuitionSettings,
  saveSkippedEntries,
  saveTuitionSettings,
  type SkippedClassEntry,
  type TuitionSettings,
} from './utils/skippedTuition';
import { usePullToRefresh } from './utils/usePullToRefresh';
import { isRecentNotificationDate } from './utils/dates';
import {
  parseSavedThemeAppearance,
  parseSavedThemeColor,
  resolveThemeConfig,
} from './utils/theme';
import {
  collectUnseenUpdates,
  getMessageUpdateKey,
  getNoticeUpdateKey,
  hideUpdatesOverlayToday,
  isUpdatesOverlayHiddenToday,
  loadSeenUpdateKeys,
  markUpdatesAsSeen,
} from './utils/updates';
import { PERIOD_TIMES } from './data/scheduleMeta';
import { LoginScreen } from './components/LoginScreen';
import { HomeView } from './components/HomeView';

const TimetableView = lazy(() =>
  import('./components/TimetableView').then((m) => ({ default: m.TimetableView }))
);
const CoursePageView = lazy(() =>
  import('./components/CoursePageView').then((m) => ({ default: m.CoursePageView }))
);
const MessagesView = lazy(() =>
  import('./components/MessagesView').then((m) => ({ default: m.MessagesView }))
);
const NoticesView = lazy(() =>
  import('./components/NoticesView').then((m) => ({ default: m.NoticesView }))
);
const PortalView = lazy(() =>
  import('./components/PortalView').then((m) => ({ default: m.PortalView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const InstallAppSheet = lazy(() =>
  import('./components/InstallAppSheet').then((m) => ({ default: m.InstallAppSheet }))
);
const FeedbackSheet = lazy(() =>
  import('./components/FeedbackSheet').then((m) => ({ default: m.FeedbackSheet }))
);
const MessageDetailSheet = lazy(() =>
  import('./components/MessageDetailSheet').then((m) => ({ default: m.MessageDetailSheet }))
);
const LiveReaderSheet = lazy(() =>
  import('./components/DetailSheets').then((m) => ({ default: m.LiveReaderSheet }))
);
const NoticeDetailSheet = lazy(() =>
  import('./components/DetailSheets').then((m) => ({ default: m.NoticeDetailSheet }))
);
const UpdatesOverlaySheet = lazy(() =>
  import('./components/UpdatesOverlaySheet').then((m) => ({ default: m.UpdatesOverlaySheet }))
);
const CreditsSheet = lazy(() =>
  import('./components/CreditsSheet').then((m) => ({ default: m.CreditsSheet }))
);
const ShareSheet = lazy(() =>
  import('./components/ShareSheet').then((m) => ({ default: m.ShareSheet }))
);
const ChangelogSheet = lazy(() =>
  import('./components/ChangelogSheet').then((m) => ({ default: m.ChangelogSheet }))
);
const SyllabusSheet = lazy(() =>
  import('./components/SyllabusSheet').then((m) => ({ default: m.SyllabusSheet }))
);
import type {
  AppTab,
  CalendarEventItem,
  CalendarMonthData,
  CcsMessageDetail,
  CcsMessageItem,
  CcsMessageListData,
  CleanDocument,
  CourseDetailData,
  CourseItem,
  CreditsGradesData,
  DayKey,
  MenuLinkItem,
  MessageFolder,
  NoticeDetailData,
  NoticeItem,
  PortalPayload,
  PostbackAction,
  SyllabusData,
  ThemeAppearance,
  ThemeColorId,
} from './types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INSTALL_DISMISSED_KEY = 'vibe-ccs-install-dismissed';
const PORTAL_CACHE_KEY = 'vibe-ccs-portal-cache';

function loadCachedPortal(): PortalPayload | null {
  try {
    const raw = localStorage.getItem(PORTAL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    return normalizeLivePayload(parsed);
  } catch {
    return null;
  }
}

function saveCachedPortal(portal: PortalPayload) {
  try {
    localStorage.setItem(PORTAL_CACHE_KEY, JSON.stringify(portal));
  } catch {
    // Ignore storage quota errors
  }
}

function clearCachedPortal() {
  try {
    localStorage.removeItem(PORTAL_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function checkStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(display-mode: standalone)').matches) return true;
  return Boolean((window.navigator as { standalone?: boolean }).standalone);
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
  const [themeColor, setThemeColor] = useState<ThemeColorId>(() =>
    parseSavedThemeColor(
      localStorage.getItem('ccs-mono-theme-color'),
      localStorage.getItem('ccs-mono-theme')
    )
  );
  const [themeAppearance, setThemeAppearance] = useState<ThemeAppearance>(() =>
    parseSavedThemeAppearance(
      localStorage.getItem('ccs-mono-theme-appearance'),
      localStorage.getItem('ccs-mono-theme')
    )
  );
  const [themeTick, setThemeTick] = useState(0);
  const [seenKeysVersion, setSeenKeysVersion] = useState(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    return localStorage.getItem('ccs-mono-motion') === 'calm';
  });

  const [portal, setPortal] = useState<PortalPayload | null>(() => loadCachedPortal());
  const [checkingSession, setCheckingSession] = useState<boolean>(() => loadCachedPortal() === null);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [activeCourse, setActiveCourse] = useState<CourseItem | null>(null);
  const [courseDetailCache, setCourseDetailCache] = useState<Record<string, CourseDetailData>>({});
  const [courseDetailLoading, setCourseDetailLoading] = useState(false);
  const [courseDetailError, setCourseDetailError] = useState<string | null>(null);
  const [selectedNotice, setSelectedNotice] = useState<NoticeItem | null>(null);
  const [noticeDetailCache, setNoticeDetailCache] = useState<Record<string, NoticeDetailData>>({});
  const [noticeDetailLoading, setNoticeDetailLoading] = useState(false);
  const [noticeDetailError, setNoticeDetailError] = useState<string | null>(null);

  // Calendar state
  const [calendarCache, setCalendarCache] = useState<Record<string, CalendarMonthData>>({});
  const [calendarYm, setCalendarYm] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [timetableModeOverride, setTimetableModeOverride] = useState<'day' | 'week' | 'calendar' | null>(null);

  // Live CCS2 Reader sheet state
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerHistory, setReaderHistory] = useState<CleanDocument[]>([]);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [creditsLoading, setCreditsLoading] = useState(false);
  const [creditsData, setCreditsData] = useState<CreditsGradesData | null>(null);
  const [creditsError, setCreditsError] = useState<string | null>(null);
  const [syllabusOpen, setSyllabusOpen] = useState(false);
  const [syllabusUrl, setSyllabusUrl] = useState<string | null>(null);
  const [syllabusLoading, setSyllabusLoading] = useState(false);
  const [syllabusError, setSyllabusError] = useState<string | null>(null);
  const [syllabusCache, setSyllabusCache] = useState<Record<string, SyllabusData>>({});
  const [skippedEntries, setSkippedEntries] = useState<SkippedClassEntry[]>(() =>
    loadSkippedEntries(portal?.profile.loginId)
  );
  const [tuitionSettings, setTuitionSettings] = useState<TuitionSettings>(() =>
    loadTuitionSettings(portal?.profile.loginId, portal?.profile.department)
  );
  const [shareOpen, setShareOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [updatesOverlayOpen, setUpdatesOverlayOpen] = useState(false);
  const [unseenUpdates, setUnseenUpdates] = useState<{
    messages: CcsMessageItem[];
    notices: NoticeItem[];
    keys: string[];
  }>({ messages: [], notices: [], keys: [] });
  const updatesCheckedRef = useRef(false);
  const mainContentRef = useRef<HTMLElement | null>(null);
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

  // Sync theme attributes & mobile browser theme-color (supports Light/Dark/Auto per color)
  const resolvedTheme = useMemo(
    () => resolveThemeConfig(themeColor, themeAppearance),
    [themeColor, themeAppearance, themeTick] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    if (themeAppearance !== 'auto') return;
    const id = window.setInterval(() => setThemeTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, [themeAppearance]);

  const handleToggleTheme = useCallback(() => {
    setThemeAppearance(resolvedTheme.polarity === 'light' ? 'dark' : 'light');
  }, [resolvedTheme.polarity]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme.polarity);
    document.documentElement.setAttribute('data-palette', resolvedTheme.color);
    localStorage.setItem('ccs-mono-theme-color', themeColor);
    localStorage.setItem('ccs-mono-theme-appearance', themeAppearance);
    const metaTheme = document.getElementById('meta-theme-color');
    const metaApple = document.getElementById('meta-apple-status');
    if (metaTheme) metaTheme.setAttribute('content', resolvedTheme.metaColor);
    if (metaApple) metaApple.setAttribute('content', resolvedTheme.polarity === 'dark' ? 'black-translucent' : 'default');
  }, [themeColor, themeAppearance, resolvedTheme]);

  useEffect(() => {
    localStorage.setItem('ccs-mono-motion', reducedMotion ? 'calm' : 'dynamic');
  }, [reducedMotion]);

  // Revalidate live CCS session in a single round-trip (Stale-While-Revalidate)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const homeRes = await fetch('/api/portal/home');
        if (homeRes.status === 401) {
          clearCachedPortal();
          if (active) setPortal(null);
          return;
        }
        if (homeRes.ok) {
          const homeData = await homeRes.json();
          if (active && homeData.portal) {
            const normalized = normalizeLivePayload(homeData.portal);
            setPortal(normalized);
            saveCachedPortal(normalized);
          }
        }
      } catch {
        // Offline or cold start — keep cached portal visible if present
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

  const loadCalendar = useCallback(
    async (ym?: string, options: { force?: boolean; silent?: boolean } = {}) => {
      if (!portal || portal.mode !== 'live') return;
      const targetYm = ym?.trim() || '';
      if (targetYm) {
        setCalendarYm(targetYm);
      }
      if (!options.force && targetYm && calendarCache[targetYm]) {
        return;
      }
      if (!options.silent) {
        setCalendarLoading(true);
        setCalendarError(null);
      }
      try {
        const query = targetYm ? `?ym=${encodeURIComponent(targetYm)}` : '';
        const res = await fetch(`/api/calendar${query}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.calendar) {
          throw new Error(data.error || 'カレンダーの取得に失敗しました。');
        }
        const cal = data.calendar as CalendarMonthData;
        setCalendarYm(cal.ym);
        setCalendarCache((prev) => ({ ...prev, [cal.ym]: cal }));
      } catch (err) {
        if (!options.silent) {
          setCalendarError(err instanceof Error ? err.message : 'カレンダーの読み込みに失敗しました。');
        }
      } finally {
        if (!options.silent) {
          setCalendarLoading(false);
        }
      }
    },
    [portal, calendarCache]
  );

  useEffect(() => {
    if (portal?.mode === 'live') {
      void loadCalendar(undefined, { silent: true });
    }
  }, [portal?.mode, portal?.fetchedAt]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const openCourseByUrl = useCallback(
    (url: string, opts?: { title?: string; period?: number | null; date?: string; courseId?: string | null }) => {
      const idMatch = url.match(/[?&]jugyou_id=([^&#]+)/i);
      const jugyouId = opts?.courseId || (idMatch ? decodeURIComponent(idMatch[1]) : '');
      const matched = portal?.courses.find(
        (c) => (jugyouId && c.url?.includes(`jugyou_id=${jugyouId}`)) || c.url === url
      );
      if (matched) {
        handleOpenCourse(matched);
        return;
      }
      const period = (opts?.period && opts.period >= 1 && opts.period <= 6 ? opts.period : 1) as CourseItem['period'];
      const time = PERIOD_TIMES[period];
      const dateMatch = opts?.date?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const weekdayKeys: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
      const dayKey: DayKey = dateMatch
        ? weekdayKeys[new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3])).getDay()]
        : 'mon';
      handleOpenCourse({
        id: jugyouId || url,
        day: dayKey,
        period,
        startTime: time.start,
        endTime: time.end,
        title: opts?.title || '授業ページ',
        code: jugyouId,
        instructor: '',
        campus: '',
        room: '',
        credits: 0,
        attendanceRate: 100,
        attendedCount: 0,
        totalSessions: 0,
        status: 'normal',
        syllabusSummary: '',
        materials: [],
        url,
      });
    },
    [portal?.courses, handleOpenCourse]
  );

  const handleOpenCalendarEvent = useCallback(
    (ev: CalendarEventItem) => {
      if (ev.courseId || (ev.url && /JP03001\.aspx/i.test(ev.url))) {
        openCourseByUrl(ev.url || `https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP03001.aspx?jugyou_id=${ev.courseId}`, {
          title: ev.title,
          period: ev.period,
          date: ev.date,
          courseId: ev.courseId,
        });
        return;
      }
      if (ev.url || ev.postback) {
        void handleOpenLiveLink(ev.url, ev.postback);
      }
    },
    [openCourseByUrl] // eslint-disable-line react-hooks/exhaustive-deps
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
    setSyllabusCache({});
    setSyllabusOpen(false);
    setCalendarCache({});
    setCalendarError(null);
    setMessagesCache({});
    setMessageFolder('all');
    setMessagePage(1);
    const normalized = normalizeLivePayload(data.portal);
    updatesCheckedRef.current = false;
    setUpdatesOverlayOpen(false);
    setPortal(normalized);
    saveCachedPortal(normalized);
    setActiveTab('home');
    showToast('CCSに接続しました');
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    clearCachedPortal();
    updatesCheckedRef.current = false;
    setUpdatesOverlayOpen(false);
    setPortal(null);
    setActiveCourse(null);
    setCourseDetailCache({});
    setSyllabusCache({});
    setSyllabusOpen(false);
    setSelectedNotice(null);
    setReaderOpen(false);
    setReaderHistory([]);
    setCalendarCache({});
    setCalendarError(null);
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
      const res = await fetch('/api/portal/home?force=1');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || '更新に失敗しました');
      }
      const normalized = normalizeLivePayload(data.portal);
      setPortal(normalized);
      saveCachedPortal(normalized);
      setCourseDetailCache({});
      setSyllabusCache({});
      setCalendarCache({});
      void loadCalendar(calendarYm, { force: true, silent: true });
      if (activeCourse?.url) {
        void loadCourseDetail(activeCourse, true);
      }
      setMessagesCache({});
      void loadMessages(messageFolder, messagePage, { force: true, silent: true });
      if (messageFolder !== 'all' || messagePage !== 1) {
        void loadMessages('all', 1, { force: true, silent: true });
      }
      showToast('CCSの最新情報を取得しました');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更新エラー');
    } finally {
      setRefreshing(false);
    }
  };

  const anySheetOpen = Boolean(
    selectedNotice ||
      syllabusOpen ||
      creditsOpen ||
      messageDetailOpen ||
      readerOpen ||
      shareOpen ||
      changelogOpen ||
      feedbackOpen ||
      installSheetOpen ||
      updatesOverlayOpen
  );

  const {
    pullDistance,
    isPulling,
    isReady: pullRefreshReady,
  } = usePullToRefresh({
    containerRef: mainContentRef,
    refreshing,
    disabled: anySheetOpen,
    enabled: Boolean(portal),
    onRefresh: () => {
      void handleRefresh();
    },
  });

  useEffect(() => {
    setSkippedEntries(loadSkippedEntries(portal?.profile.loginId));
    setTuitionSettings(loadTuitionSettings(portal?.profile.loginId, portal?.profile.department));
  }, [portal?.profile.loginId, portal?.profile.department]);

  const handleToggleSkippedCourse = useCallback(
    (course: CourseItem, dateIso: string, dayClassCount: number) => {
      const key = buildSkippedEntryKey(dateIso, course.id);
      const loginId = portal?.profile.loginId;
      setSkippedEntries((prev) => {
        const exists = prev.some((item) => item.key === key);
        const next = exists
          ? prev.filter((item) => item.key !== key)
          : [
              ...prev,
              {
                key,
                date: dateIso,
                courseId: course.id,
                courseTitle: course.title,
                period: course.period,
                dayClassCount: Math.max(1, dayClassCount),
                recordedAt: new Date().toISOString(),
              },
            ];
        saveSkippedEntries(next, loginId);
        return next;
      });
    },
    [portal?.profile.loginId]
  );

  const handleSetSkippedCoursesForDate = useCallback(
    (courses: CourseItem[], dateIso: string, skipAll: boolean) => {
      if (courses.length === 0) return;
      const loginId = portal?.profile.loginId;
      const dayClassCount = Math.max(1, courses.length);
      const targetKeys = new Set(courses.map((c) => buildSkippedEntryKey(dateIso, c.id)));
      setSkippedEntries((prev) => {
        let next: SkippedClassEntry[];
        if (skipAll) {
          const existingKeys = new Set(prev.map((item) => item.key));
          const nowIso = new Date().toISOString();
          const additions: SkippedClassEntry[] = [];
          for (const course of courses) {
            const key = buildSkippedEntryKey(dateIso, course.id);
            if (!existingKeys.has(key)) {
              additions.push({
                key,
                date: dateIso,
                courseId: course.id,
                courseTitle: course.title,
                period: course.period,
                dayClassCount,
                recordedAt: nowIso,
              });
            }
          }
          next = [...prev, ...additions];
        } else {
          next = prev.filter((item) => !targetKeys.has(item.key));
        }
        saveSkippedEntries(next, loginId);
        return next;
      });
    },
    [portal?.profile.loginId]
  );

  const handleUpdateTuitionSettings = useCallback(
    (next: TuitionSettings) => {
      setTuitionSettings(next);
      saveTuitionSettings(next, portal?.profile.loginId);
    },
    [portal?.profile.loginId]
  );

  const handleRemoveSkippedEntry = useCallback(
    (key: string) => {
      const loginId = portal?.profile.loginId;
      setSkippedEntries((prev) => {
        const next = prev.filter((item) => item.key !== key);
        saveSkippedEntries(next, loginId);
        return next;
      });
    },
    [portal?.profile.loginId]
  );

  const handleResetSkippedEntries = useCallback(() => {
    setSkippedEntries([]);
    saveSkippedEntries([], portal?.profile.loginId);
  }, [portal?.profile.loginId]);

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
    markUpdatesAsSeen([getMessageUpdateKey(msg)], portal?.profile.loginId);
    setSeenKeysVersion((v) => v + 1);
    const inlineOnDesktop = isDesktop && activeTab === 'messages';
    setSelectedMessagePreview(msg);
    if (!msg.url) {
      showToast('このメッセージのURLが取得できませんでした');
      return;
    }
    void fetchMessageDetailByUrl(msg.url, msg, !inlineOnDesktop);
  };

  const handleSelectNotice = (notice: NoticeItem) => {
    markUpdatesAsSeen([getNoticeUpdateKey(notice)], portal?.profile.loginId);
    setSeenKeysVersion((v) => v + 1);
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
    setNoticeDetailError(null);
    if (notice.unread) {
      setPortal((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          notices: prev.notices.map((n) => (n.id === notice.id ? { ...n, unread: false } : n)),
        };
      });
    }

    if (portal?.mode === 'live' && notice.url && !noticeDetailCache[notice.url]) {
      const targetUrl = notice.url;
      setNoticeDetailLoading(true);
      void fetch(`/api/notices/detail?url=${encodeURIComponent(targetUrl)}`, {
        credentials: 'same-origin',
      })
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok || !data.ok || !data.detail) {
            throw new Error(data.error || 'お知らせ詳細の取得に失敗しました。');
          }
          setNoticeDetailCache((prev) => ({ ...prev, [targetUrl]: data.detail as NoticeDetailData }));
        })
        .catch((err) => {
          setNoticeDetailError(
            err instanceof Error ? err.message : 'お知らせ詳細の取得に失敗しました。'
          );
        })
        .finally(() => {
          setNoticeDetailLoading(false);
        });
    } else {
      setNoticeDetailLoading(false);
    }
  };

  const openCreditsSheet = async (targetUrl?: string | null) => {
    setCreditsOpen(true);
    setCreditsLoading(true);
    setCreditsError(null);
    try {
      const qs = targetUrl ? `?url=${encodeURIComponent(targetUrl)}` : '';
      const res = await fetch(`/api/credits${qs}`, { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.data) {
        throw new Error(data.error || '単位・成績情報の読み込みに失敗しました。');
      }
      setCreditsData(data.data as CreditsGradesData);
    } catch (err) {
      setCreditsError(
        err instanceof Error ? err.message : '単位・成績情報の読み込みに失敗しました。'
      );
    } finally {
      setCreditsLoading(false);
    }
  };

  const openSyllabus = useCallback(
    async (targetUrl: string, force = false) => {
      if (!portal || portal.mode !== 'live' || !targetUrl) return;
      setSyllabusUrl(targetUrl);
      setSyllabusOpen(true);
      setSyllabusError(null);
      if (!force && syllabusCache[targetUrl]) {
        setSyllabusLoading(false);
        return;
      }
      setSyllabusLoading(true);
      try {
        const res = await fetch(`/api/syllabus?url=${encodeURIComponent(targetUrl)}`, {
          credentials: 'same-origin',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok || !data.syllabus) {
          throw new Error(data.error || 'シラバスの読み込みに失敗しました。');
        }
        setSyllabusCache((prev) => ({
          ...prev,
          [targetUrl]: data.syllabus as SyllabusData,
        }));
      } catch (err) {
        setSyllabusError(err instanceof Error ? err.message : 'シラバスの読み込みに失敗しました。');
      } finally {
        setSyllabusLoading(false);
      }
    },
    [portal, syllabusCache]
  );

  const syllabusFallbackCourse = useMemo(() => {
    if (!syllabusUrl) return null;
    if (activeCourse?.url && courseDetailCache[activeCourse.url]?.syllabusUrl === syllabusUrl) {
      return activeCourse;
    }
    const idMatch = syllabusUrl.match(/[?&]jugyou_id=([^&#]+)/i);
    const jugyouId = idMatch ? decodeURIComponent(idMatch[1]) : '';
    if (!jugyouId) return null;
    if (activeCourse?.url?.includes(`jugyou_id=${jugyouId}`)) return activeCourse;
    return portal?.courses.find((c) => c.url?.includes(`jugyou_id=${jugyouId}`)) || null;
  }, [syllabusUrl, activeCourse, courseDetailCache, portal?.courses]);

  const handleOpenLiveLink = async (
    url?: string | null,
    postback?: PostbackAction | null,
    options?: { raw?: boolean; label?: string }
  ) => {
    if (!portal) return;
    if (!options?.raw && !postback && url && isSyllabusUrl(url)) {
      setReaderOpen(false);
      void openSyllabus(url);
      return;
    }
    if (!postback && url && isDirectCcsSubmissionUrl(url, options?.label)) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!postback && url && /JP03001\.aspx/i.test(url)) {
      setReaderOpen(false);
      openCourseByUrl(url);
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
    if (/KJ10008\.aspx/i.test(targetUrl) || /履修歴|成績/.test(item.label)) {
      void openCreditsSheet(targetUrl || undefined);
      return;
    }
    if (targetUrl) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    handleOpenLiveLink(item.url, item.postback);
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
  const currentReaderDoc = readerHistory.length > 0 ? readerHistory[readerHistory.length - 1] : null;

  const activeMessagesData: CcsMessageListData | null = portal
    ? messagesCache[`${messageFolder}:${messagePage}`] || null
    : null;

  const allMessagesData: CcsMessageListData | null = portal
    ? messagesCache['all:1'] || activeMessagesData
    : null;

  useEffect(() => {
    if (!portal || portal.mode !== 'live') return;
    const allList = messagesCache['all:1'];
    if (!allList || updatesCheckedRef.current) return;
    updatesCheckedRef.current = true;

    if (isUpdatesOverlayHiddenToday(portal.profile.loginId)) return;

    const found = collectUnseenUpdates(
      allList.messages,
      portal.notices,
      portal.profile.loginId
    );
    if (found.messages.length > 0 || found.notices.length > 0) {
      setUnseenUpdates(found);
      setUpdatesOverlayOpen(true);
    }
  }, [portal, messagesCache]);

  const handleDismissUpdatesOverlay = useCallback(
    (hideToday?: boolean) => {
      if (hideToday) {
        hideUpdatesOverlayToday(portal?.profile.loginId);
      }
      markUpdatesAsSeen(unseenUpdates.keys, portal?.profile.loginId);
      setSeenKeysVersion((v) => v + 1);
      setUpdatesOverlayOpen(false);
    },
    [unseenUpdates.keys, portal?.profile.loginId]
  );

  const handleOpenMessageFromOverlay = useCallback(
    (msg: CcsMessageItem, hideToday?: boolean) => {
      if (hideToday) {
        hideUpdatesOverlayToday(portal?.profile.loginId);
      }
      markUpdatesAsSeen(unseenUpdates.keys, portal?.profile.loginId);
      setSeenKeysVersion((v) => v + 1);
      setUpdatesOverlayOpen(false);
      handleSelectMessage(msg);
    },
    [unseenUpdates.keys, portal?.profile.loginId] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handleOpenNoticeFromOverlay = useCallback(
    (notice: NoticeItem, hideToday?: boolean) => {
      if (hideToday) {
        hideUpdatesOverlayToday(portal?.profile.loginId);
      }
      markUpdatesAsSeen(unseenUpdates.keys, portal?.profile.loginId);
      setSeenKeysVersion((v) => v + 1);
      setUpdatesOverlayOpen(false);
      handleSelectNotice(notice);
    },
    [unseenUpdates.keys, portal?.profile.loginId] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const seenUpdateKeys = useMemo(
    () => loadSeenUpdateKeys(portal?.profile.loginId).keys,
    [portal?.profile.loginId, seenKeysVersion]
  );

  const isUnseenRecentMessage = (m: CcsMessageItem) =>
    isRecentNotificationDate(m.date, 3) && !seenUpdateKeys.has(getMessageUpdateKey(m));
  const isUnseenRecentNotice = (n: NoticeItem) =>
    isRecentNotificationDate(n.date, 3) && !seenUpdateKeys.has(getNoticeUpdateKey(n));

  const latestMessages = allMessagesData ? allMessagesData.messages : [];
  const recentMessageCount = latestMessages.filter(isUnseenRecentMessage).length;
  const recentNoticeCount = portal
    ? portal.notices.filter(isUnseenRecentNotice).length
    : 0;
  const recentFolderCounts = {
    all: recentMessageCount,
    jugyou: latestMessages.filter(
      (m) => m.category === '授業連絡' && isUnseenRecentMessage(m)
    ).length,
    hitudoku: latestMessages.filter(
      (m) => m.category === '必読情報' && isUnseenRecentMessage(m)
    ).length,
    soudan: (messagesCache['soudan:1']?.messages || []).filter(isUnseenRecentMessage).length,
    reply: (messagesCache['reply:1']?.messages || []).filter(isUnseenRecentMessage).length,
  };

  const navTabs: { id: AppTab; label: string; icon: typeof Home; hasBadge?: boolean; badgeCount?: number }[] = [
    { id: 'home', label: 'ホーム', icon: Home },
    { id: 'timetable', label: '時間割', icon: CalendarDays },
    { id: 'messages', label: 'メッセージ', icon: Mail, badgeCount: recentMessageCount },
    { id: 'notices', label: 'お知らせ', icon: Bell, badgeCount: recentNoticeCount },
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
                  N.
                </div>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', letterSpacing: '0.12em' }}>
                  NEXGU
                </span>
              </motion.div>
            </div>
          ) : !portal ? (
            <LoginScreen
              theme={resolvedTheme.polarity}
              onToggleTheme={handleToggleTheme}
              onLogin={handleLogin}
            />
          ) : (
            <>
              {/* Desktop Left Sidebar (>= 1024px) */}
              <aside className="desktop-sidebar" aria-label="サイドナビゲーション">
                <div>
                  <div className="brand-mark" style={{ padding: '4px 6px' }}>
                    <div className="brand-cube">N.</div>
                    <div className="brand-titles">
                      <span className="brand-name">NEXGU</span>
                      <span className="brand-sub" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>ネグ</span>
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
                    <span>ログアウト</span>
                  </button>
                </div>
              </aside>

              {/* Main Workspace Column */}
              <div className="app-main-col">
                {/* Sticky Glassmorphic Top Header */}
                <header className="top-header">
                  <div className="brand-mark top-header-brand">
                    <div className="brand-cube">N.</div>
                    <div className="brand-titles">
                      <span className="brand-name">NEXGU</span>
                    </div>
                  </div>

                  <div className="top-header-context">
                    <span style={{ fontSize: 14, fontWeight: 700 }}>
                      {activeCourse
                        ? activeCourse.title
                        : activeTab === 'settings'
                          ? '設定'
                          : navTabs.find((t) => t.id === activeTab)?.label || 'NEXGU'}
                    </span>
                    {portal.profile.year && (
                      <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {portal.profile.year}
                      </span>
                    )}
                  </div>

                  <div className="header-actions">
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
                      onClick={handleToggleTheme}
                      className="icon-btn"
                      aria-label="テーマ切替"
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.span
                          key={resolvedTheme.polarity}
                          initial={{ rotate: -65, opacity: 0, scale: 0.6 }}
                          animate={{ rotate: 0, opacity: 1, scale: 1 }}
                          exit={{ rotate: 65, opacity: 0, scale: 0.6 }}
                          transition={{ duration: 0.2 }}
                          style={{ display: 'grid', placeItems: 'center' }}
                        >
                          {resolvedTheme.polarity === 'light' ? <Moon size={15} /> : <Sun size={15} />}
                        </motion.span>
                      </AnimatePresence>
                    </motion.button>
                  </div>
                </header>

                {/* Main View Area */}
                <main ref={mainContentRef} className="app-content">
                  <div
                    aria-live="polite"
                    style={{
                      height: refreshing ? 44 : pullDistance > 0 ? Math.max(0, pullDistance * 0.72) : 0,
                      opacity: refreshing ? 1 : pullDistance > 8 ? Math.min(1, pullDistance / 36) : 0,
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: isPulling
                        ? 'none'
                        : 'height 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease',
                      pointerEvents: 'none',
                    }}
                  >
                    <div
                      className={`tag ${pullRefreshReady || refreshing ? 'tag-solid' : ''}`}
                      style={{
                        padding: '5px 12px',
                        fontSize: 11.5,
                        marginBottom: 8,
                        transition: 'background-color 0.16s ease, color 0.16s ease',
                      }}
                    >
                      {refreshing ? (
                        <>
                          <RefreshCw size={12} className="spin" />
                          <span>更新中...</span>
                        </>
                      ) : (
                        <>
                          <ArrowDown
                            size={12}
                            style={{
                              transform: pullRefreshReady ? 'rotate(180deg)' : 'rotate(0deg)',
                              transition: 'transform 0.18s ease',
                            }}
                          />
                          <span>{pullRefreshReady ? '離して更新' : '引き下げて更新'}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="app-content-inner">
                    <Suspense fallback={null}>
                      <AnimatePresence mode="wait">
                      {activeCourse ? (
                        <CoursePageView
                          key={`course-${activeCourse.id}`}
                          course={activeCourse}
                          detail={activeCourse.url ? courseDetailCache[activeCourse.url] || null : null}
                          loading={courseDetailLoading}
                          error={courseDetailError}
                          isLive
                          onBack={() => setActiveCourse(null)}
                          onRefresh={() => {
                            if (activeCourse.url) {
                              void loadCourseDetail(activeCourse, true);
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
                            recentMessageCount={recentMessageCount}
                            latestMessages={latestMessages}
                            calendar={(() => {
                              const d = new Date();
                              const curYm = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
                              return calendarCache[curYm] || calendarCache[calendarYm] || Object.values(calendarCache)[0] || null;
                            })()}
                            onSelectCourse={handleOpenCourse}
                            onSelectNotice={handleSelectNotice}
                            onSelectMessage={handleSelectMessage}
                            onToggleAssignment={handleToggleAssignment}
                            onToggleSurvey={handleToggleSurvey}
                            onJumpTab={setActiveTab}
                            onOpenCalendar={() => {
                              setTimetableModeOverride('calendar');
                              setActiveTab('timetable');
                              void loadCalendar(calendarYm);
                            }}
                            onOpenLiveLink={handleOpenLiveLink}
                            skippedEntries={skippedEntries}
                            tuitionSettings={tuitionSettings}
                            onToggleSkippedCourse={handleToggleSkippedCourse}
                            onSetSkippedCoursesForDate={handleSetSkippedCoursesForDate}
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
                            calendar={calendarCache[calendarYm] || null}
                            calendarLoading={calendarLoading}
                            calendarError={calendarError}
                            calendarYm={calendarYm}
                            onChangeCalendarMonth={(ym) => void loadCalendar(ym)}
                            onOpenCalendarEvent={handleOpenCalendarEvent}
                            modeOverride={timetableModeOverride}
                            onModeChange={(mode) => {
                              setTimetableModeOverride(mode);
                              if (mode === 'calendar') {
                                void loadCalendar(calendarYm);
                              }
                            }}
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
                            recentCounts={recentFolderCounts}
                            loading={messagesLoading}
                            error={messagesError}
                            isLive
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
                              void loadMessages(messageFolder, messagePage, { force: true });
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
                            onOpenCredits={() => void openCreditsSheet()}
                            onOpenShare={() => setShareOpen(true)}
                            skippedEntries={skippedEntries}
                            tuitionSettings={tuitionSettings}
                            onUpdateTuitionSettings={handleUpdateTuitionSettings}
                            onRemoveSkippedEntry={handleRemoveSkippedEntry}
                            onResetSkippedEntries={handleResetSkippedEntries}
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
                            themeColor={themeColor}
                            themeAppearance={themeAppearance}
                            resolvedThemeLabel={resolvedTheme.label}
                            autoPeriodLabel={resolvedTheme.periodLabel}
                            reducedMotion={reducedMotion}
                            isStandalone={isStandalone}
                            canNativeInstall={Boolean(deferredInstallPrompt)}
                            installPromptDismissed={installDismissedPermanent}
                            onSelectColor={setThemeColor}
                            onSelectAppearance={setThemeAppearance}
                            onToggleMotion={() => setReducedMotion((v) => !v)}
                            onOpenInstallGuide={() => setInstallSheetOpen(true)}
                            onToggleInstallPromptAuto={handleToggleInstallPromptAuto}
                            onCopyDiagnostics={handleCopyDiagnostics}
                            onOpenFeedback={() => setFeedbackOpen(true)}
                            onOpenShare={() => setShareOpen(true)}
                            onOpenChangelog={() => setChangelogOpen(true)}
                            onLogout={handleLogout}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>
                    </Suspense>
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
              <Suspense fallback={null}>
              {updatesOverlayOpen && (
                <UpdatesOverlaySheet
                  open={updatesOverlayOpen}
                  messages={unseenUpdates.messages}
                  notices={unseenUpdates.notices}
                  onSelectMessage={handleOpenMessageFromOverlay}
                  onSelectNotice={handleOpenNoticeFromOverlay}
                  onDismissAll={handleDismissUpdatesOverlay}
                />
              )}

              {selectedNotice && (
                <NoticeDetailSheet
                  notice={selectedNotice}
                  detail={selectedNotice.url ? noticeDetailCache[selectedNotice.url] || null : null}
                  loading={noticeDetailLoading}
                  error={noticeDetailError}
                  isLive={portal.mode === 'live'}
                  onClose={() => setSelectedNotice(null)}
                  onOpenLive={handleOpenLiveLink}
                />
              )}

              {creditsOpen && (
                <CreditsSheet
                  open={creditsOpen}
                  loading={creditsLoading}
                  data={creditsData}
                  error={creditsError}
                  onClose={() => setCreditsOpen(false)}
                  onRefresh={() => void openCreditsSheet(creditsData?.url)}
                />
              )}

              {syllabusOpen && (
                <SyllabusSheet
                  open={syllabusOpen}
                  loading={syllabusLoading}
                  syllabus={syllabusUrl ? syllabusCache[syllabusUrl] || null : null}
                  error={syllabusError}
                  url={syllabusUrl}
                  fallbackCourse={syllabusFallbackCourse}
                  onClose={() => setSyllabusOpen(false)}
                  onRefresh={() => {
                    if (syllabusUrl) void openSyllabus(syllabusUrl, true);
                  }}
                  onOpenRawReader={(rawUrl) => {
                    void handleOpenLiveLink(rawUrl, null, { raw: true });
                  }}
                  onOpenLiveLink={handleOpenLiveLink}
                />
              )}

              {messageDetailOpen && (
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
              )}

              {readerOpen && (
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
              )}

              {feedbackOpen && (
                <FeedbackSheet
                  open={feedbackOpen}
                  onClose={() => setFeedbackOpen(false)}
                  currentTab={activeTab}
                  onSubmitted={showToast}
                />
              )}

              {shareOpen && (
                <ShareSheet
                  open={shareOpen}
                  onClose={() => setShareOpen(false)}
                  onNotify={showToast}
                />
              )}

              {changelogOpen && (
                <ChangelogSheet
                  open={changelogOpen}
                  onClose={() => setChangelogOpen(false)}
                />
              )}

              {installSheetOpen && (
                <InstallAppSheet
                  open={installSheetOpen}
                  isStandalone={isStandalone}
                  hasNativePrompt={Boolean(deferredInstallPrompt)}
                  installing={installingApp}
                  defaultDontShowAgain={installDismissedPermanent}
                  onTriggerNativeInstall={handleTriggerNativeInstall}
                  onDismiss={handleDismissInstallSheet}
                />
              )}
              </Suspense>
            </>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}

export default App;
