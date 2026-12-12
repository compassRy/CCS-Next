import * as cheerio from 'cheerio';

export const CCS_ORIGIN = 'https://ccs2.ngu.ac.jp';
export const CCS_LOGIN_URL = `${CCS_ORIGIN}/CCS2/WebSite/Portal/Login/LOGINCCS.aspx`;
const FETCH_TIMEOUT_MS = 20_000;

const USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

/**
 * Validate that any URL requested through the proxy strictly stays on ccs2.ngu.ac.jp
 */
export function resolveAllowedCcsUrl(rawUrl, baseUrl = CCS_LOGIN_URL) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('URLが指定されていません。');
  }
  const trimmed = rawUrl.trim();
  if (/^(javascript|mailto|tel|data):/i.test(trimmed)) {
    throw new Error('許可されていないスキームです。');
  }
  const resolved = new URL(trimmed, baseUrl);
  if (resolved.origin !== CCS_ORIGIN) {
    throw new Error(`許可されていないドメインです: ${resolved.origin}`);
  }
  return resolved.toString();
}

function decodeHtmlBuffer(buffer, contentType = '') {
  const ct = contentType.toLowerCase();
  const tryCharset = (label) => {
    try {
      return new TextDecoder(label).decode(buffer);
    } catch {
      return null;
    }
  };

  if (ct.includes('shift_jis') || ct.includes('shift-jis') || ct.includes('sjis') || ct.includes('windows-31j')) {
    return tryCharset('shift_jis') ?? new TextDecoder('utf-8').decode(buffer);
  }
  if (ct.includes('euc-jp')) {
    return tryCharset('euc-jp') ?? new TextDecoder('utf-8').decode(buffer);
  }

  const utf8Text = new TextDecoder('utf-8').decode(buffer);
  const metaMatch = utf8Text.slice(0, 2048).match(/charset=["']?\s*([a-zA-Z0-9_-]+)/i);
  if (metaMatch) {
    const declared = metaMatch[1].toLowerCase();
    if (declared.includes('shift') || declared.includes('sjis') || declared.includes('31j')) {
      return tryCharset('shift_jis') ?? utf8Text;
    }
    if (declared.includes('euc')) {
      return tryCharset('euc-jp') ?? utf8Text;
    }
  }
  return utf8Text;
}

export class CcsSessionClient {
  constructor() {
    /** @type {Map<string, string>} */
    this.cookies = new Map();
    this.lastUrl = CCS_LOGIN_URL;
    this.homeUrl = null;
    this.lastHtml = '';
    this.lastFormState = null;
    this.userId = null;
    this.userName = null;
    this.authenticated = false;
    this.createdAt = Date.now();
    this.lastActiveAt = Date.now();
  }

  touch() {
    this.lastActiveAt = Date.now();
  }

  _cookieHeader() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  _absorbSetCookies(headers) {
    const list =
      typeof headers.getSetCookie === 'function'
        ? headers.getSetCookie()
        : headers.get('set-cookie')
          ? [headers.get('set-cookie')]
          : [];

    for (const raw of list) {
      if (!raw) continue;
      const firstPart = raw.split(';')[0];
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx <= 0) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const value = firstPart.slice(eqIdx + 1).trim();
      if (!name) continue;
      if (value === '' || /max-age=0/i.test(raw)) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }
    }
  }

  async fetchWithRedirects(url, options = {}, maxHops = 10) {
    let currentUrl = resolveAllowedCcsUrl(url, this.lastUrl);
    let method = options.method || 'GET';
    let body = options.body;
    let headers = { ...(options.headers || {}) };

    for (let hop = 0; hop <= maxHops; hop++) {
      const reqHeaders = {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
        Referer: this.lastUrl || CCS_LOGIN_URL,
        ...headers,
      };
      const cookieStr = this._cookieHeader();
      if (cookieStr) {
        reqHeaders.Cookie = cookieStr;
      }

      let res;
      try {
        res = await fetch(currentUrl, {
          method,
          headers: reqHeaders,
          body,
          redirect: 'manual',
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
      } catch (err) {
        if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
          throw new Error('CCS2サーバーからの応答がタイムアウトしました。時間をおいて再度お試しください。');
        }
        throw err;
      }

      this._absorbSetCookies(res.headers);

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          const buf = await res.arrayBuffer();
          return {
            status: res.status,
            url: currentUrl,
            contentType: res.headers.get('content-type') || '',
            html: decodeHtmlBuffer(buf, res.headers.get('content-type') || ''),
          };
        }
        currentUrl = resolveAllowedCcsUrl(location, currentUrl);
        // Follow 301/302/303 as GET (standard browser behavior for ASP.NET WebForms redirects)
        if (res.status !== 307 && res.status !== 308) {
          method = 'GET';
          body = undefined;
          delete headers['Content-Type'];
        }
        continue;
      }

      const buf = await res.arrayBuffer();
      const contentType = res.headers.get('content-type') || '';
      const html = decodeHtmlBuffer(buf, contentType);
      this.lastUrl = currentUrl;
      this.lastHtml = html;
      this.lastFormState = extractFormState(html, currentUrl);
      this.touch();
      return { status: res.status, url: currentUrl, contentType, html };
    }

    throw new Error('リダイレクト回数が上限を超えました。');
  }

  async login(loginId, password) {
    if (!loginId || !password) {
      throw new Error('ログインIDとパスワードを入力してください。');
    }

    // 1. GET LOGINCCS.aspx to acquire fresh cookies and ASP.NET WebForms hidden fields
    const initial = await this.fetchWithRedirects(CCS_LOGIN_URL, { method: 'GET' });
    const $init = cheerio.load(initial.html);
    const form = $init('form#form1, form').first();
    const action = form.attr('action') || './LOGINCCS.aspx';
    const postUrl = resolveAllowedCcsUrl(action, initial.url);

    const payload = new URLSearchParams();
    form.find('input[type="hidden"]').each((_, el) => {
      const name = $init(el).attr('name');
      if (name) {
        payload.set(name, $init(el).attr('value') ?? '');
      }
    });

    // Standard ASP.NET WebForms postback parameters observed on LOGINCCS.aspx
    payload.set('__EVENTTARGET', 'ctlLogin');
    payload.set('__EVENTARGUMENT', '');
    if (!payload.has('__LASTFOCUS')) {
      payload.set('__LASTFOCUS', '');
    }
    payload.set('ctlLoginId', loginId);
    payload.set('ctlLoginPassword', password);

    // 2. POST credentials
    const result = await this.fetchWithRedirects(postUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: CCS_ORIGIN,
        Referer: initial.url,
      },
      body: payload.toString(),
    });

    const isStillLoginPage =
      /LOGINCCS\.aspx/i.test(result.url) &&
      (result.html.includes('ctlLoginId') || result.html.includes('ctlLoginPassword'));

    if (isStillLoginPage) {
      const errMsg = extractLoginError(result.html);
      throw new Error(
        errMsg || 'ログインに失敗しました。ログインIDまたはパスワードを確認してください。'
      );
    }

    this.authenticated = true;
    this.userId = loginId;
    this.homeUrl = result.url;

    const parsed = parsePortalPage(result.html, result.url, loginId);
    if (parsed.profile.name) {
      this.userName = parsed.profile.name;
    }
    return parsed;
  }

  async fetchPortalHome() {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const target = this.homeUrl || this.lastUrl || CCS_LOGIN_URL;
    const result = await this.fetchWithRedirects(target, { method: 'GET' });
    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCS2のセッションが期限切れになりました。再度ログインしてください。');
    }
    return parsePortalPage(result.html, result.url, this.userId);
  }

  async fetchPage(targetUrl) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const resolved = resolveAllowedCcsUrl(targetUrl, this.lastUrl || this.homeUrl || CCS_LOGIN_URL);
    const result = await this.fetchWithRedirects(resolved, { method: 'GET' });
    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCS2のセッションが期限切れになりました。再度ログインしてください。');
    }
    return extractCleanDocument(result.html, result.url);
  }

  async postback(eventTarget, eventArgument = '', pageUrl = null, extraFields = {}) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    if (pageUrl && pageUrl !== this.lastUrl) {
      await this.fetchWithRedirects(pageUrl, { method: 'GET' });
    }
    const formState = this.lastFormState;
    if (!formState) {
      throw new Error('現在のページにポストバック可能なフォームがありません。');
    }
    const payload = new URLSearchParams();
    for (const [k, v] of Object.entries(formState.hiddenFields)) {
      payload.set(k, v);
    }
    payload.set('__EVENTTARGET', eventTarget || '');
    payload.set('__EVENTARGUMENT', eventArgument || '');
    for (const [k, v] of Object.entries(extraFields || {})) {
      if (typeof v === 'string') {
        payload.set(k, v);
      }
    }

    const result = await this.fetchWithRedirects(formState.actionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: CCS_ORIGIN,
        Referer: this.lastUrl,
      },
      body: payload.toString(),
    });

    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCS2のセッションが期限切れになりました。再度ログインしてください。');
    }
    return extractCleanDocument(result.html, result.url);
  }
}

function extractLoginError(html) {
  const $ = cheerio.load(html);
  const candidates = [
    '[id*="Err"]',
    '[id*="Error"]',
    '[id*="Msg"]',
    '[id*="Message"]',
    '.error',
    '.err_msg',
    '.alert',
    '.validation-summary-errors',
    'span[style*="red"]',
    'font[color="red"]',
  ];

  for (const sel of candidates) {
    const texts = [];
    $(sel).each((_, el) => {
      const t = $(el).text().replace(/\s+/g, ' ').trim();
      if (t && t.length >= 4 && t.length <= 240) {
        texts.push(t);
      }
    });
    if (texts.length > 0) {
      return texts[0];
    }
  }

  // Sometimes ASP.NET injects alert('...') in a script block
  const alertMatch = html.match(/alert\(\s*['"]([^'"]{4,200})['"]\s*\)/i);
  if (alertMatch) {
    return alertMatch[1].replace(/\\n/g, ' ').trim();
  }
  return null;
}

function extractFormState(html, baseUrl) {
  const $ = cheerio.load(html);
  const form = $('form').first();
  if (!form.length) return null;
  const action = form.attr('action') || baseUrl;
  let actionUrl = baseUrl;
  try {
    actionUrl = resolveAllowedCcsUrl(action, baseUrl);
  } catch {
    actionUrl = baseUrl;
  }

  const hiddenFields = {};
  form.find('input[type="hidden"]').each((_, el) => {
    const name = $(el).attr('name');
    if (name) {
      hiddenFields[name] = $(el).attr('value') ?? '';
    }
  });
  return { actionUrl, hiddenFields };
}

function parsePostbackCall(attrValue) {
  if (!attrValue) return null;
  const match = attrValue.match(/__doPostBack\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]*)['"]\s*\)/);
  if (!match) return null;
  return { eventTarget: match[1], eventArgument: match[2] };
}

function cleanText(str) {
  return (str || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function classifyNoticeCategory(text) {
  if (/休講|補講|教室変更|授業変更|時間変更/.test(text)) return 'class_change';
  if (/重要|緊急|必読|締切|期限|警告/.test(text)) return 'important';
  if (/就職|キャリア|インターン|企業|説明会/.test(text)) return 'career';
  return 'academic';
}

export function parsePortalPage(html, pageUrl, loginId = '') {
  const $ = cheerio.load(html);
  const title = cleanText($('title').text()) || '名古屋学院大学 CCS2';

  // Detect user name if displayed in header/welcome block
  let userName = '';
  const bodyTextSample = cleanText($('header, .head_area, #header, [id*="Header"], [id*="User"], [id*="Name"]').text());
  const nameMatch = bodyTextSample.match(/([^\s　]{2,12}(?:\s+[^\s　]{1,10})?)\s*(?:さん|様)/);
  if (nameMatch) {
    userName = nameMatch[1].trim();
  }

  // Extract navigation links & postback actions
  const menuLinks = [];
  const seenLinkKeys = new Set();

  $('a, input[type="button"], input[type="submit"], button').each((_, el) => {
    const $el = $(el);
    const label = cleanText($el.text() || $el.attr('value') || $el.attr('title') || $el.find('img').attr('alt'));
    if (!label || label.length > 80) return;

    const href = $el.attr('href') || '';
    const onclick = $el.attr('onclick') || '';
    const postback = parsePostbackCall(href) || parsePostbackCall(onclick);

    let resolvedUrl = null;
    if (href && !href.startsWith('#') && !/^javascript:/i.test(href)) {
      try {
        resolvedUrl = resolveAllowedCcsUrl(href, pageUrl);
      } catch {
        // Ignore external non-CCS links from proxy navigation, keep separately if needed
        return;
      }
    }

    if (!resolvedUrl && !postback) return;

    const key = `${label}|${resolvedUrl || ''}|${postback?.eventTarget || ''}`;
    if (seenLinkKeys.has(key)) return;
    seenLinkKeys.add(key);

    menuLinks.push({
      id: `link-${menuLinks.length + 1}`,
      label,
      url: resolvedUrl,
      postback,
      section: detectMenuSection(label),
    });
  });

  // Extract notices/announcements heuristically from lists & tables
  const notices = [];
  const seenNotices = new Set();

  $('tr, li, dl').each((_, el) => {
    const $el = $(el);
    // Avoid huge container rows
    if ($el.find('table').length > 0) return;
    const text = cleanText($el.text());
    if (text.length < 10 || text.length > 300) return;

    const dateMatch = text.match(/(20\d{2}[\/.-]\d{1,2}[\/.-]\d{1,2}|\d{1,2}[\/月]\d{1,2}日?)/);
    const anchor = $el.find('a').first();
    const anchorText = cleanText(anchor.text());
    const hasKeyword = /休講|補講|教室変更|お知らせ|連絡|募集|履修|試験|レポート|提出|説明会|案内|重要/.test(text);

    if (!dateMatch && !hasKeyword) return;

    const titleText = anchorText && anchorText.length >= 4 ? anchorText : text.replace(dateMatch?.[0] || '', '').trim();
    if (!titleText || titleText.length < 4 || seenNotices.has(titleText)) return;
    seenNotices.add(titleText);

    const href = anchor.attr('href') || '';
    const onclick = anchor.attr('onclick') || '';
    const postback = parsePostbackCall(href) || parsePostbackCall(onclick);
    let url = null;
    if (href && !href.startsWith('#') && !/^javascript:/i.test(href)) {
      try {
        url = resolveAllowedCcsUrl(href, pageUrl);
      } catch {
        url = null;
      }
    }

    notices.push({
      id: `live-notice-${notices.length + 1}`,
      title: titleText.slice(0, 120),
      summary: text.slice(0, 220),
      date: dateMatch ? dateMatch[1] : '新着',
      category: classifyNoticeCategory(text),
      sender: 'CCS2 ポータル',
      unread: /未読|NEW|新着/i.test(text),
      url,
      postback,
    });
  });

  // Extract class alerts specifically
  const alerts = notices
    .filter((n) => n.category === 'class_change')
    .slice(0, 8)
    .map((n, idx) => ({
      id: `live-alert-${idx + 1}`,
      type: /休講/.test(n.summary) ? 'cancel' : /補講/.test(n.summary) ? 'makeup' : 'room',
      course: n.title,
      detail: n.summary,
      date: n.date,
      url: n.url,
      postback: n.postback,
    }));

  // Clean reader view of the current portal page
  const cleanDocument = extractCleanDocument(html, pageUrl);

  return {
    mode: 'live',
    pageUrl,
    pageTitle: title,
    fetchedAt: new Date().toISOString(),
    profile: {
      loginId,
      name: userName || loginId,
      campus: '名古屋学院大学',
      department: 'CCS2 ライブ接続中',
    },
    menuLinks: menuLinks.slice(0, 80),
    notices: notices.slice(0, 40),
    alerts,
    cleanDocument,
  };
}

function detectMenuSection(label) {
  if (/時間割|休講|補講|シラバス|出席|授業/.test(label)) return '授業・時間割';
  if (/履修|成績|単位|試験|教務/.test(label)) return '履修・成績';
  if (/課題|レポート|教材|テスト|アンケート/.test(label)) return '学習支援';
  if (/就職|キャリア|進路|求人/.test(label)) return 'キャリア';
  if (/連絡|お知らせ|メール|掲示|通知/.test(label)) return 'お知らせ';
  if (/パスワード|設定|ログアウト|ヘルプ/.test(label)) return 'アカウント';
  return 'ポータルメニュー';
}

export function extractCleanDocument(html, pageUrl) {
  const $ = cheerio.load(html);
  $('script, style, noscript, iframe, link, meta').remove();

  const title =
    cleanText($('h1, h2, .page-title, .title, title').first().text()) || 'CCS2 ページ';

  const blocks = [];

  // Extract meaningful headings & paragraphs
  $('h1, h2, h3, h4, p, .notice, .message, [id*="lbl"], [id*="Msg"]').each((_, el) => {
    const $el = $(el);
    if ($el.parents('table').length > 0) return;
    const text = cleanText($el.text());
    if (!text || text.length < 2 || text.length > 1000) return;
    const tag = el.tagName?.toLowerCase() || 'p';
    blocks.push({
      type: tag.startsWith('h') ? 'heading' : 'text',
      text,
    });
  });

  // Extract tables cleanly (strip inline legacy styling)
  const tables = [];
  $('table').each((_, tbl) => {
    const $tbl = $(tbl);
    if ($tbl.find('table').length > 0) return; // Only innermost data tables
    const rows = [];
    $tbl.find('tr').each((__, tr) => {
      const cells = [];
      $(tr)
        .find('th, td')
        .each((___, cell) => {
          const $cell = $(cell);
          const a = $cell.find('a').first();
          const href = a.attr('href') || '';
          const onclick = a.attr('onclick') || '';
          const postback = parsePostbackCall(href) || parsePostbackCall(onclick);
          let url = null;
          if (href && !href.startsWith('#') && !/^javascript:/i.test(href)) {
            try {
              url = resolveAllowedCcsUrl(href, pageUrl);
            } catch {
              url = null;
            }
          }
          cells.push({
            text: cleanText($cell.text()),
            isHeader: cell.tagName?.toLowerCase() === 'th',
            url,
            postback,
          });
        });
      if (cells.some((c) => c.text.length > 0)) {
        rows.push(cells);
      }
    });
    if (rows.length > 0 && rows.length <= 120) {
      tables.push({ rows });
    }
  });

  // Extract actionable links on this page
  const actions = [];
  const seen = new Set();
  $('a, input[type="button"], input[type="submit"], button').each((_, el) => {
    const $el = $(el);
    const label = cleanText($el.text() || $el.attr('value') || $el.attr('title'));
    if (!label || label.length > 80) return;
    const href = $el.attr('href') || '';
    const onclick = $el.attr('onclick') || '';
    const postback = parsePostbackCall(href) || parsePostbackCall(onclick);
    let url = null;
    if (href && !href.startsWith('#') && !/^javascript:/i.test(href)) {
      try {
        url = resolveAllowedCcsUrl(href, pageUrl);
      } catch {
        return;
      }
    }
    if (!url && !postback) return;
    const key = `${label}|${url || ''}|${postback?.eventTarget || ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    actions.push({ label, url, postback });
  });

  // Deduplicate consecutive identical text blocks
  const dedupedBlocks = [];
  const seenText = new Set();
  for (const b of blocks) {
    if (seenText.has(b.text)) continue;
    seenText.add(b.text);
    dedupedBlocks.push(b);
    if (dedupedBlocks.length >= 80) break;
  }

  return {
    url: pageUrl,
    title,
    blocks: dedupedBlocks,
    tables: tables.slice(0, 12),
    actions: actions.slice(0, 60),
  };
}
