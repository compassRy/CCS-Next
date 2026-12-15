import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { CcsSessionClient, CCS_LOGIN_URL } from './ccsClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE = 'ccs_mono_sid';
const SESSION_TTL_MS = 60 * 60 * 1000; // 60 minutes
const MAX_SESSIONS = 500;

/** @type {Map<string, CcsSessionClient>} */
const sessions = new Map();

const FEEDBACK_CATEGORIES = new Set(['機能リクエスト', 'デザイン・UI', '不具合報告', 'その他']);
const MAX_FEEDBACK_ENTRIES = 100;
const FEEDBACK_RATE_WINDOW_MS = 10 * 60 * 1000;
const FEEDBACK_RATE_MAX = 10;
const feedbackEntries = [];
/** @type {Map<string, number[]>} */
const feedbackRateMap = new Map();

// Periodic cleanup of expired in-memory CCS sessions
setInterval(() => {
  const now = Date.now();
  for (const [sid, client] of sessions.entries()) {
    if (now - client.lastActiveAt > SESSION_TTL_MS) {
      sessions.delete(sid);
    }
  }
  for (const [ip, hits] of feedbackRateMap.entries()) {
    const recent = hits.filter((t) => now - t < FEEDBACK_RATE_WINDOW_MS);
    if (recent.length === 0) feedbackRateMap.delete(ip);
    else feedbackRateMap.set(ip, recent);
  }
}, 5 * 60 * 1000).unref();

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function getSession(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const sid = cookies[SESSION_COOKIE];
  if (!sid) return null;
  const client = sessions.get(sid);
  if (!client) return null;
  if (Date.now() - client.lastActiveAt > SESSION_TTL_MS) {
    sessions.delete(sid);
    return null;
  }
  client.touch();
  return { sid, client };
}

function isHttpsRequest(req) {
  if (req.secure) return true;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return forwardedProto === 'https';
}

function setSessionCookie(req, res, sid) {
  const secureAttr = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(sid)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secureAttr}`
  );
}

function clearSessionCookie(req, res) {
  const secureAttr = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureAttr}`
  );
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'ngu-ccs-mono',
    target: CCS_LOGIN_URL,
    timestamp: new Date().toISOString(),
  });
});

// Check current live session
app.get('/api/session', (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.json({ authenticated: false });
  }
  return res.json({
    authenticated: true,
    userId: found.client.userId,
    userName: found.client.userName || found.client.userId,
    homeUrl: found.client.homeUrl,
  });
});

// Real CCS2 ASP.NET WebForms Login
app.post('/api/auth/login', async (req, res) => {
  const { loginId, password } = req.body || {};
  if (typeof loginId !== 'string' || typeof password !== 'string' || !loginId.trim() || !password) {
    return res.status(400).json({ error: 'ログインIDとパスワードを入力してください。' });
  }

  const client = new CcsSessionClient();
  try {
    const portal = await client.login(loginId.trim(), password);
    if (sessions.size >= MAX_SESSIONS) {
      const oldestKey = sessions.keys().next().value;
      if (oldestKey) sessions.delete(oldestKey);
    }
    const sid = crypto.randomBytes(32).toString('hex');
    sessions.set(sid, client);
    setSessionCookie(req, res, sid);
    return res.json({ ok: true, portal });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'CCSへのログインに失敗しました。';
    return res.status(401).json({ error: message });
  }
});

// Logout & destroy in-memory session cookies
app.post('/api/auth/logout', (req, res) => {
  const found = getSession(req);
  if (found) {
    sessions.delete(found.sid);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// Refresh live portal home
app.get('/api/portal/home', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  try {
    const force = req.query.force === '1' || req.query.force === 'true';
    const portal = await found.client.fetchPortalHome({ force });
    return res.json({ ok: true, portal });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ポータル情報の取得に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

// Fetch any allowlisted CCS2 subpage and return clean monochrome reader payload
app.get('/api/portal/page', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const url = typeof req.query.url === 'string' ? req.query.url : '';
  if (!url) {
    return res.status(400).json({ error: 'URLパラメータが必要です。' });
  }
  try {
    const doc = await found.client.fetchPage(url);
    return res.json({ ok: true, document: doc });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ページの取得に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

// Execute ASP.NET WebForms __doPostBack on current CCS2 page
app.post('/api/portal/postback', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const { eventTarget, eventArgument, pageUrl, extraFields } = req.body || {};
  if (typeof eventTarget !== 'string' || !eventTarget) {
    return res.status(400).json({ error: 'eventTarget が必要です。' });
  }
  try {
    const doc = await found.client.postback(eventTarget, eventArgument || '', pageUrl || null, extraFields);
    return res.json({ ok: true, document: doc });
  } catch (err) {
    const message = err instanceof Error ? err.message : '操作の実行に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

// Sanitized structural diagnostics for live CCS2 pages (no passwords or cookies)
app.get('/api/portal/debug', (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  return res.json({
    ok: true,
    diagnostics: found.client.getDiagnosticSnapshot(),
  });
});

const MESSAGE_FOLDERS = new Set(['all', 'jugyou', 'hitudoku', 'soudan', 'reply']);

// Fetch CCS message list by folder and page
app.get('/api/messages', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const rawFolder = typeof req.query.folder === 'string' ? req.query.folder : 'all';
  const folder = MESSAGE_FOLDERS.has(rawFolder) ? rawFolder : 'all';
  const rawPage = Number.parseInt(String(req.query.page || '1'), 10);
  const page = Number.isFinite(rawPage) ? Math.max(1, Math.min(50, rawPage)) : 1;

  try {
    const data = await found.client.fetchMessages(folder, page);
    return res.json({ ok: true, data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'メッセージ一覧の取得に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

// Fetch clean structured CCS message detail (also marks message read on CCS)
app.get('/api/messages/detail', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!url) {
    return res.status(400).json({ error: 'URLパラメータが必要です。' });
  }

  try {
    const detail = await found.client.fetchMessageDetail(url);
    return res.json({ ok: true, detail });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'メッセージ詳細の取得に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

// Fetch clean structured CCS notice detail (TP11011.aspx)
app.get('/api/notices/detail', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!url) {
    return res.status(400).json({ error: 'URLパラメータが必要です。' });
  }

  try {
    const detail = await found.client.fetchNoticeDetail(url);
    return res.json({ ok: true, detail });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'お知らせ詳細の取得に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

// Fetch clean structured MinutePaper / survey form (JP22002.aspx)
app.get('/api/minutepaper', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!url) {
    return res.status(400).json({ error: 'URLパラメータが必要です。' });
  }

  try {
    const form = await found.client.fetchMinutePaper(url);
    return res.json({ ok: true, form });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ミニッツペーパーの取得に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

// Submit MinutePaper / survey answer (executes 2-step ASP.NET confirm + submit)
app.post('/api/minutepaper/submit', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
  if (!url) {
    return res.status(400).json({ error: 'URLが必要です。' });
  }

  try {
    const result = await found.client.submitMinutePaper(url, answers);
    return res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ミニッツペーパーの送信に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(400).json({ error: message });
  }
});

// CCS Folder (TP15001.aspx) listing & operations
app.get('/api/folder', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const url = typeof req.query.url === 'string' && req.query.url.trim()
    ? req.query.url.trim()
    : undefined;
  try {
    const folder = await found.client.fetchCcsFolder(url);
    return res.json({ ok: true, folder });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'CCSフォルダの取得に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

app.post('/api/folder/upload', express.json({ limit: '35mb' }), async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const { addFileUrl, folderUrl, fileName, mimeType, dataBase64, displayName, explanation } = req.body || {};
  if (!addFileUrl || !dataBase64 || typeof dataBase64 !== 'string') {
    return res.status(400).json({ error: 'ファイルデータが不足しています。' });
  }
  try {
    const buffer = Buffer.from(dataBase64, 'base64');
    const folder = await found.client.uploadCcsFolderFile(
      addFileUrl,
      { fileName, mimeType, buffer, displayName, explanation },
      folderUrl
    );
    return res.json({ ok: true, folder });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ファイルの登録に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(400).json({ error: message });
  }
});

app.post('/api/folder/mkdir', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const { addFolderUrl, folderUrl, name, explanation } = req.body || {};
  try {
    const folder = await found.client.createCcsFolderDir(
      addFolderUrl,
      { name, explanation },
      folderUrl
    );
    return res.json({ ok: true, folder });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'フォルダの作成に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(400).json({ error: message });
  }
});

app.post('/api/folder/link', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const { addLinkUrl, folderUrl, url, name, explanation } = req.body || {};
  try {
    const folder = await found.client.createCcsFolderLink(
      addLinkUrl,
      { url, name, explanation },
      folderUrl
    );
    return res.json({ ok: true, folder });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'リンクURLの登録に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(400).json({ error: message });
  }
});

app.post('/api/folder/delete', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const { folderUrl, checkboxName, checkboxNames } = req.body || {};
  const list = Array.isArray(checkboxNames) ? checkboxNames : checkboxName ? [checkboxName] : [];
  try {
    const folder = await found.client.deleteCcsFolderItems(folderUrl, list);
    return res.json({ ok: true, folder });
  } catch (err) {
    const message = err instanceof Error ? err.message : '削除に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(400).json({ error: message });
  }
});

// Fetch clean structured CCS course page detail (JP03001.aspx)
app.get('/api/courses/detail', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!url) {
    return res.status(400).json({ error: 'URLパラメータが必要です。' });
  }

  try {
    const detail = await found.client.fetchCourseDetail(url);
    return res.json({ ok: true, detail });
  } catch (err) {
    const message = err instanceof Error ? err.message : '授業ページの取得に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

app.get('/api/calendar', async (req, res) => {
  const found = getSession(req);
  if (!found) {
    return res.status(401).json({ error: 'セッションが見つかりません。再ログインしてください。' });
  }

  const rawYm = typeof req.query?.ym === 'string' ? req.query.ym.trim() : '';
  if (rawYm && !/^\d{6}$/.test(rawYm)) {
    return res.status(400).json({ error: '年月はYYYYMM形式で指定してください。' });
  }

  try {
    const calendar = await found.client.fetchCalendar(rawYm || null);
    return res.json({ calendar });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'カレンダーの取得に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

// Authenticated file proxy for CCS attachments on ccs2.ngu.ac.jp
app.get('/api/portal/download', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!url) {
    return res.status(400).json({ error: 'URLパラメータが必要です。' });
  }

  try {
    const file = await found.client.downloadFile(url);
    const safeDisposition = /^[\x20-\x7e]+$/.test(file.contentDisposition || '')
      ? file.contentDisposition
      : 'attachment';
    res.setHeader('Content-Type', file.contentType || 'application/octet-stream');
    res.setHeader('Content-Disposition', safeDisposition);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(file.buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ファイルのダウンロードに失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

// Authenticated image proxy for CCS teacher portraits and inline media on ccs2.ngu.ac.jp
app.get('/api/portal/image', async (req, res) => {
  const found = getSession(req);
  if (!found || !found.client.authenticated) {
    return res.status(401).json({ error: '未ログイン状態です。' });
  }
  const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!url) {
    return res.status(400).json({ error: 'URLパラメータが必要です。' });
  }

  try {
    const file = await found.client.downloadFile(url);
    const ct = file.contentType || '';
    if (!/^image\/(jpeg|jpg|png|gif|webp|avif)(?:;|$)/i.test(ct)) {
      return res.status(415).json({ error: '画像ファイルを取得できませんでした。' });
    }
    res.setHeader('Content-Type', ct);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.send(file.buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : '画像の取得に失敗しました。';
    if (!found.client.authenticated) {
      sessions.delete(found.sid);
      clearSessionCookie(req, res);
      return res.status(401).json({ error: message });
    }
    return res.status(502).json({ error: message });
  }
});

// Receive user improvement feedback / bug reports
app.post('/api/feedback', async (req, res) => {
  const now = Date.now();
  const ip = req.ip || 'unknown';
  const recent = (feedbackRateMap.get(ip) || []).filter((t) => now - t < FEEDBACK_RATE_WINDOW_MS);
  if (recent.length >= FEEDBACK_RATE_MAX) {
    return res.status(429).json({ error: '送信回数が上限に達しました。しばらくしてからお試しください。' });
  }

  const rawCategory = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
  const category = FEEDBACK_CATEGORIES.has(rawCategory) ? rawCategory : '機能リクエスト';
  const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (rawMessage.length < 3 || rawMessage.length > 1000) {
    return res.status(400).json({ error: '改善案は3〜1000文字で入力してください。' });
  }
  const context = typeof req.body?.context === 'string' ? req.body.context.trim().slice(0, 60) : '';

  recent.push(now);
  feedbackRateMap.set(ip, recent);

  const entry = {
    id: crypto.randomBytes(8).toString('hex'),
    category,
    message: rawMessage,
    context,
    createdAt: new Date(now).toISOString(),
  };

  feedbackEntries.unshift(entry);
  if (feedbackEntries.length > MAX_FEEDBACK_ENTRIES) {
    feedbackEntries.length = MAX_FEEDBACK_ENTRIES;
  }
  console.log('[VIBE-CCS FEEDBACK]', JSON.stringify(entry));

  let forwarded = false;
  const webhookUrl = (process.env.FEEDBACK_WEBHOOK_URL || '').trim();
  if (webhookUrl.startsWith('https://')) {
    const summary = `[Vibe CCS / ${category}]${context ? ` (${context})` : ''}\n${rawMessage}`;
    try {
      const hookRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: summary, text: summary }),
        signal: AbortSignal.timeout(5000),
      });
      forwarded = hookRes.ok;
    } catch {
      forwarded = false;
    }
  }

  return res.json({ ok: true, id: entry.id, forwarded });
});

// Serve built PWA in production mode
if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      setHeaders(res, filePath) {
        const base = path.basename(filePath);
        if (base === 'index.html' || base === 'sw.js' || base === 'manifest.webmanifest') {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );
  app.get('/{*splat}', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

function getLanUrls(port) {
  const nets = os.networkInterfaces();
  const urls = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  Vibe CCS Server running:`);
  console.log(`  - Local:   http://localhost:${PORT}`);
  for (const lan of getLanUrls(PORT)) {
    console.log(`  - Phone:   ${lan}`);
  }
  console.log('');
});

function shutdown() {
  sessions.clear();
  server.close(() => process.exit(0));
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
