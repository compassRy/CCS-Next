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

// Periodic cleanup of expired in-memory CCS2 sessions
setInterval(() => {
  const now = Date.now();
  for (const [sid, client] of sessions.entries()) {
    if (now - client.lastActiveAt > SESSION_TTL_MS) {
      sessions.delete(sid);
    }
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
    const message = err instanceof Error ? err.message : 'CCS2へのログインに失敗しました。';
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
    const portal = await found.client.fetchPortalHome();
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
  console.log(`\n  CCS MONO Server running:`);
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
