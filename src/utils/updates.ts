import { isRecentNotificationDate } from './dates';
import type { CcsMessageItem, NoticeItem } from '../types';

const SEEN_KEY_PREFIX = 'vibe-ccs-seen-updates-v1';
const HIDE_TODAY_KEY_PREFIX = 'vibe-ccs-updates-hidden-date-v1';
const MAX_STORED_KEYS = 250;

export function getTodayDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function hideTodayStorageKeyFor(loginId?: string): string {
  return loginId ? `${HIDE_TODAY_KEY_PREFIX}:${loginId}` : HIDE_TODAY_KEY_PREFIX;
}

export function isUpdatesOverlayHiddenToday(
  loginId?: string,
  now: Date = new Date()
): boolean {
  try {
    return localStorage.getItem(hideTodayStorageKeyFor(loginId)) === getTodayDateKey(now);
  } catch {
    return false;
  }
}

export function hideUpdatesOverlayToday(
  loginId?: string,
  now: Date = new Date()
): void {
  try {
    localStorage.setItem(hideTodayStorageKeyFor(loginId), getTodayDateKey(now));
  } catch {
    // Ignore storage quota errors
  }
}

function stripHistoryToken(url?: string | null): string {
  if (!url) return '';
  return url
    .replace(/([?&])history_token=[^&]*&?/gi, '$1')
    .replace(/[?&]$/, '');
}

export function getMessageUpdateKey(msg: CcsMessageItem): string {
  const cleanUrl = stripHistoryToken(msg.url);
  if (cleanUrl) return `msg:${cleanUrl}`;
  return `msg:${msg.date}|${msg.sender}|${msg.subject}`;
}

export function getNoticeUpdateKey(notice: NoticeItem): string {
  const cleanUrl = stripHistoryToken(notice.url);
  if (cleanUrl) return `notice:${cleanUrl}`;
  return `notice:${notice.date}|${notice.sender}|${notice.title}`;
}

function storageKeyFor(loginId?: string): string {
  return loginId ? `${SEEN_KEY_PREFIX}:${loginId}` : SEEN_KEY_PREFIX;
}

export function loadSeenUpdateKeys(loginId?: string): {
  initialized: boolean;
  keys: Set<string>;
} {
  try {
    const raw = localStorage.getItem(storageKeyFor(loginId));
    if (!raw) {
      return { initialized: false, keys: new Set() };
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { initialized: false, keys: new Set() };
    }
    return {
      initialized: true,
      keys: new Set(parsed.filter((v): v is string => typeof v === 'string')),
    };
  } catch {
    return { initialized: false, keys: new Set() };
  }
}

export function markUpdatesAsSeen(keysToAdd: string[], loginId?: string): void {
  if (keysToAdd.length === 0) return;
  try {
    const { keys } = loadSeenUpdateKeys(loginId);
    const merged = Array.from(new Set([...keys, ...keysToAdd]));
    const trimmed =
      merged.length > MAX_STORED_KEYS
        ? merged.slice(merged.length - MAX_STORED_KEYS)
        : merged;
    localStorage.setItem(storageKeyFor(loginId), JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function collectUnseenUpdates(
  messages: CcsMessageItem[],
  notices: NoticeItem[],
  loginId?: string
): {
  messages: CcsMessageItem[];
  notices: NoticeItem[];
  keys: string[];
} {
  const { initialized, keys: seen } = loadSeenUpdateKeys(loginId);

  const unseenMessages = messages
    .filter((m) => {
      const key = getMessageUpdateKey(m);
      if (seen.has(key)) return false;
      if (initialized) {
        return Boolean(m.unread) || isRecentNotificationDate(m.date, 7);
      }
      return Boolean(m.unread) || isRecentNotificationDate(m.date, 3);
    })
    .slice(0, 6);

  const unseenNotices = notices
    .filter((n) => {
      const key = getNoticeUpdateKey(n);
      if (seen.has(key)) return false;
      if (initialized) {
        return Boolean(n.unread) || isRecentNotificationDate(n.date, 7);
      }
      return Boolean(n.unread) || isRecentNotificationDate(n.date, 3);
    })
    .slice(0, 6);

  const keys = [
    ...unseenMessages.map(getMessageUpdateKey),
    ...unseenNotices.map(getNoticeUpdateKey),
  ];

  return {
    messages: unseenMessages,
    notices: unseenNotices,
    keys,
  };
}
