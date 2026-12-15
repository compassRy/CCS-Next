import * as cheerio from 'cheerio';

export const CCS_ORIGIN = 'https://ccs2.ngu.ac.jp';
export const CCS_LOGIN_URL = `${CCS_ORIGIN}/CCS2/WebSite/Portal/Login/LOGINCCS.aspx`;
export const CCS_MESSAGE_FOLDER_URLS = {
  all: `${CCS_ORIGIN}/CCS2/WebSite/Portal/Top/TP10001.aspx`,
  jugyou: `${CCS_ORIGIN}/CCS2/WebSite/Portal/Top/TP10001.aspx?jugyou=1`,
  hitudoku: `${CCS_ORIGIN}/CCS2/WebSite/Portal/Top/TP10001.aspx?hitudoku=1`,
  soudan: `${CCS_ORIGIN}/CCS2/WebSite/Portal/Top/TP10002.aspx`,
  reply: `${CCS_ORIGIN}/CCS2/WebSite/Portal/Top/TP10003.aspx`,
};
export const CCS_NEW_INQUIRY_URL = `${CCS_ORIGIN}/CCS2/WebSite/Portal/Top/TP10122.aspx?mode=add`;
export const CCS_CALENDAR_URL = `${CCS_ORIGIN}/CCS2/WebSite/Portal/Top/TP19001.aspx`;
export const CCS_FOLDER_URL = `${CCS_ORIGIN}/CCS2/WebSite/Portal/Top/TP15001.aspx`;
const FETCH_TIMEOUT_MS = 20_000;
const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
const PORTAL_CACHE_TTL_MS = 90_000;

const NGU_PERIOD_TIMES = {
  1: { start: '09:00', end: '10:30' },
  2: { start: '10:45', end: '12:15' },
  3: { start: '13:00', end: '14:30' },
  4: { start: '14:45', end: '16:15' },
  5: { start: '16:30', end: '18:00' },
  6: { start: '18:10', end: '19:40' },
};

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
  if (resolved.protocol === 'http:' && resolved.hostname === 'ccs2.ngu.ac.jp') {
    resolved.protocol = 'https:';
  }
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
    this.lastSnapshots = [];
    this.lastParseSummary = null;
    this.calendarState = null;
    this.lastPortalCache = null;
    this.minutePaperStates = new Map();
    this.timetableUrl = null;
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

  async fetchSubresource(url, options = {}, maxHops = 10) {
    const updateState = Boolean(options.updateState);
    let currentUrl = resolveAllowedCcsUrl(url, options.baseUrl || this.lastUrl);
    let method = options.method || 'GET';
    let body = options.body;
    let headers = { ...(options.headers || {}) };
    let referer = options.referer || this.lastUrl || CCS_LOGIN_URL;

    for (let hop = 0; hop <= maxHops; hop++) {
      const reqHeaders = {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
        Referer: referer,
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
          throw new Error('CCSサーバーからの応答がタイムアウトしました。時間をおいて再度お試しください。');
        }
        throw err;
      }

      this._absorbSetCookies(res.headers);

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          const buf = await res.arrayBuffer();
          const ct = res.headers.get('content-type') || '';
          const html = decodeHtmlBuffer(buf, ct);
          return {
            status: res.status,
            url: currentUrl,
            contentType: ct,
            html,
            formState: extractFormState(html, currentUrl),
          };
        }
        referer = currentUrl;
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
      const formState = extractFormState(html, currentUrl);
      if (updateState) {
        this.lastUrl = currentUrl;
        this.lastHtml = html;
        this.lastFormState = formState;
      }
      this.touch();
      return { status: res.status, url: currentUrl, contentType, html, formState };
    }

    throw new Error('リダイレクト回数が上限を超えました。');
  }

  async fetchWithRedirects(url, options = {}, maxHops = 10) {
    return this.fetchSubresource(url, { ...options, updateState: true }, maxHops);
  }

  async submitFormAction(formState, eventTarget, eventArgument = '', refererUrl = null, extraFields = {}, updateState = false) {
    const payload = new URLSearchParams();
    for (const [k, v] of Object.entries(formState.hiddenFields || {})) {
      payload.set(k, v);
    }
    if (typeof eventTarget === 'string' && eventTarget.startsWith('__SUBMIT__:')) {
      const submitName = eventTarget.slice('__SUBMIT__:'.length);
      if (submitName) {
        payload.set(submitName, eventArgument || '');
      }
    } else {
      payload.set('__EVENTTARGET', eventTarget || '');
      payload.set('__EVENTARGUMENT', eventArgument || '');
    }
    for (const [k, v] of Object.entries(extraFields || {})) {
      if (typeof v === 'string') {
        payload.set(k, v);
      }
    }

    return this.fetchSubresource(formState.actionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: CCS_ORIGIN,
        Referer: refererUrl || this.lastUrl,
      },
      referer: refererUrl || this.lastUrl,
      body: payload.toString(),
      updateState,
    });
  }

  async fetchEmbeddedFrames(html, pageUrl, visitedUrls = new Set()) {
    const $ = cheerio.load(html);
    const frameUrls = [];
    const seen = new Set();

    $('frame[src], iframe[src]').each((_, el) => {
      const src = ($(el).attr('src') || '').trim();
      if (!src || /^(about:|javascript:|data:|mailto:|tel:)/i.test(src)) return;
      try {
        const resolved = resolveAllowedCcsUrl(src, pageUrl);
        if (resolved === pageUrl || visitedUrls.has(resolved) || seen.has(resolved)) return;
        if (/LOGINCCS\.aspx|logout/i.test(resolved)) return;
        seen.add(resolved);
        frameUrls.push(resolved);
      } catch {
        // Ignore external frames
      }
    });

    const frames = [];
    for (const frameUrl of frameUrls.slice(0, 6)) {
      visitedUrls.add(frameUrl);
      try {
        const res = await this.fetchSubresource(frameUrl, { method: 'GET', referer: pageUrl });
        if (/LOGINCCS\.aspx/i.test(res.url) && res.html.includes('ctlLoginPassword')) continue;
        frames.push({ url: res.url, html: res.html, formState: res.formState });
      } catch {
        // One unreachable frame must not block portal parsing
      }
    }
    return frames;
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

    const parsed = await this.buildEnrichedPortal(result.html, result.url);
    if (parsed.profile.name && parsed.profile.name !== loginId) {
      this.userName = parsed.profile.name;
    }
    this.lastPortalCache = { portal: parsed, fetchedAt: Date.now() };
    return parsed;
  }

  async fetchPortalHome({ force = false } = {}) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    if (
      !force &&
      this.lastPortalCache &&
      Date.now() - this.lastPortalCache.fetchedAt < PORTAL_CACHE_TTL_MS
    ) {
      return this.lastPortalCache.portal;
    }

    const target = this.homeUrl || this.lastUrl || CCS_LOGIN_URL;
    const knownTimetableUrl = this.timetableUrl && this.timetableUrl !== target ? this.timetableUrl : null;

    // Fetch the portal top page and (when already known) the timetable page concurrently.
    const [result, timetableRes] = await Promise.all([
      this.fetchWithRedirects(target, { method: 'GET' }),
      knownTimetableUrl
        ? this.fetchSubresource(knownTimetableUrl, { method: 'GET', referer: target }).catch(() => null)
        : Promise.resolve(null),
    ]);

    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }

    const prefetched =
      timetableRes &&
      !(/LOGINCCS\.aspx/i.test(timetableRes.url) && timetableRes.html.includes('ctlLoginPassword'))
        ? { url: timetableRes.url, html: timetableRes.html }
        : null;

    const parsed = await this.buildEnrichedPortal(result.html, result.url, prefetched);
    if (parsed.profile.name && parsed.profile.name !== this.userId) {
      this.userName = parsed.profile.name;
    }
    this.lastPortalCache = { portal: parsed, fetchedAt: Date.now() };
    return parsed;
  }

  async buildEnrichedPortal(html, pageUrl, prefetchedTimetable = null) {
    const visited = new Set([pageUrl]);
    const snapshots = [];
    const linkContextMap = new Map();

    const recordSnapshot = (role, url, pageHtml) => {
      snapshots.push(extractPageStructureSummary(role, url, pageHtml));
    };

    const topFormState = extractFormState(html, pageUrl);
    recordSnapshot('top', pageUrl, html);
    const merged = parsePortalPage(html, pageUrl, this.userId);
    for (const link of merged.menuLinks) {
      linkContextMap.set(link.id, { pageUrl, formState: topFormState });
    }

    const topFrames = await this.fetchEmbeddedFrames(html, pageUrl, visited);
    for (const frame of topFrames) {
      recordSnapshot('frame', frame.url, frame.html);
      const frameParsed = parsePortalPage(frame.html, frame.url, this.userId);
      const addedLinks = mergePortalPayloads(merged, frameParsed, `frame-${snapshots.length}`);
      for (const link of addedLinks) {
        linkContextMap.set(link.id, { pageUrl: frame.url, formState: frame.formState });
      }
    }

    if (merged.courses.length === 0 && prefetchedTimetable) {
      visited.add(prefetchedTimetable.url);
      try {
        recordSnapshot('timetable_candidate', prefetchedTimetable.url, prefetchedTimetable.html);
        const prefParsed = parsePortalPage(prefetchedTimetable.html, prefetchedTimetable.url, this.userId);
        mergeTimetableDataIntoPortal(merged, prefParsed);
        if (merged.courses.length === 0) {
          const prefFrames = await this.fetchEmbeddedFrames(
            prefetchedTimetable.html,
            prefetchedTimetable.url,
            visited
          );
          for (const subFrame of prefFrames) {
            recordSnapshot('timetable_frame', subFrame.url, subFrame.html);
            const subParsed = parsePortalPage(subFrame.html, subFrame.url, this.userId);
            mergeTimetableDataIntoPortal(merged, subParsed);
          }
        }
      } catch {
        // fall through to candidate discovery
      }
    }

    if (merged.courses.length === 0) {
      const candidates = pickTimetableCandidates(merged.menuLinks);
      for (const cand of candidates) {
        if (cand.url && visited.has(cand.url)) continue;
        if (cand.url) visited.add(cand.url);

        try {
          let candRes = null;
          if (cand.postback) {
            const ctx = linkContextMap.get(cand.id);
            if (ctx?.formState) {
              candRes = await this.submitFormAction(
                ctx.formState,
                cand.postback.eventTarget,
                cand.postback.eventArgument || '',
                ctx.pageUrl,
                {},
                false
              );
            }
          } else if (cand.url) {
            candRes = await this.fetchSubresource(cand.url, { method: 'GET', referer: pageUrl });
          }

          if (!candRes) continue;
          if (/LOGINCCS\.aspx/i.test(candRes.url) && candRes.html.includes('ctlLoginPassword')) {
            continue;
          }

          recordSnapshot('timetable_candidate', candRes.url, candRes.html);
          const candParsed = parsePortalPage(candRes.html, candRes.url, this.userId);
          mergeTimetableDataIntoPortal(merged, candParsed);

          if (merged.courses.length === 0) {
            const subFrames = await this.fetchEmbeddedFrames(candRes.html, candRes.url, visited);
            for (const subFrame of subFrames) {
              recordSnapshot('timetable_frame', subFrame.url, subFrame.html);
              const subParsed = parsePortalPage(subFrame.html, subFrame.url, this.userId);
              mergeTimetableDataIntoPortal(merged, subParsed);
            }
          }

          if (merged.courses.length > 0) {
            if (cand.url && !cand.postback) this.timetableUrl = cand.url;
            break;
          }
        } catch {
          // Continue to next candidate on transient subpage error
        }
      }
    }

    applyAlertsToCourses(merged.courses, merged.alerts);

    if (merged.profile.name && merged.profile.name !== this.userId) {
      this.userName = merged.profile.name;
    }

    this.lastParseSummary = {
      coursesCount: merged.courses.length,
      noticesCount: merged.notices.length,
      alertsCount: merged.alerts.length,
      assignmentsCount: merged.assignments.length,
      surveysCount: merged.surveys.length,
      menuLinksCount: merged.menuLinks.length,
    };
    this.lastSnapshots = snapshots;

    return merged;
  }

  getDiagnosticSnapshot() {
    const mask = (text) => maskPersonalText(text, this.userId, this.userName);
    return {
      generatedAt: new Date().toISOString(),
      homeUrl: mask(this.homeUrl || ''),
      lastUrl: mask(this.lastUrl || ''),
      parseSummary: this.lastParseSummary,
      pages: this.lastSnapshots.map((snap) => ({
        ...snap,
        url: mask(snap.url),
        title: mask(snap.title),
        frames: snap.frames.map((f) => ({ ...f, src: mask(f.src) })),
        forms: snap.forms.map((fm) => ({ ...fm, action: mask(fm.action) })),
        links: snap.links.map((l) => ({
          ...l,
          label: mask(l.label),
          url: l.url ? mask(l.url) : null,
        })),
        tables: snap.tables.map((t) => ({
          ...t,
          sampleRows: t.sampleRows.map((row) => row.map((cell) => mask(cell))),
        })),
      })),
    };
  }

  async fetchPage(targetUrl) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const resolved = resolveAllowedCcsUrl(targetUrl, this.lastUrl || this.homeUrl || CCS_LOGIN_URL);
    const result = await this.fetchWithRedirects(resolved, { method: 'GET' });
    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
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

    const result = await this.submitFormAction(
      formState,
      eventTarget,
      eventArgument,
      this.lastUrl,
      extraFields,
      true
    );

    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }
    return extractCleanDocument(result.html, result.url);
  }

  async fetchMessages(folder = 'all', page = 1) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const base = CCS_MESSAGE_FOLDER_URLS[folder] || CCS_MESSAGE_FOLDER_URLS.all;
    const u = new URL(base);
    if (page > 1) {
      u.searchParams.set('page', String(page));
    }
    const result = await this.fetchSubresource(u.toString(), {
      method: 'GET',
      referer: this.homeUrl || this.lastUrl || CCS_LOGIN_URL,
    });
    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }
    this.touch();
    return parseMessagesListPage(result.html, result.url, folder, page);
  }

  async fetchMessageDetail(targetUrl) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const resolved = resolveAllowedCcsUrl(targetUrl, this.homeUrl || this.lastUrl || CCS_LOGIN_URL);
    const result = await this.fetchSubresource(resolved, {
      method: 'GET',
      referer: CCS_MESSAGE_FOLDER_URLS.all,
    });
    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }
    this.touch();
    return parseMessageDetailPage(result.html, result.url);
  }

  async fetchNoticeDetail(targetUrl) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const resolved = resolveAllowedCcsUrl(targetUrl, this.homeUrl || this.lastUrl || CCS_LOGIN_URL);
    const result = await this.fetchSubresource(resolved, {
      method: 'GET',
      referer: this.homeUrl || this.lastUrl || CCS_LOGIN_URL,
    });
    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }
    this.touch();
    return parseNoticeDetailPage(result.html, result.url);
  }

  async fetchMinutePaper(targetUrl) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const resolved = resolveAllowedCcsUrl(targetUrl, this.homeUrl || this.lastUrl || CCS_LOGIN_URL);
    const result = await this.fetchSubresource(resolved, {
      method: 'GET',
      referer: this.homeUrl || this.lastUrl || CCS_LOGIN_URL,
    });
    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }
    this.touch();
    const formState = extractFormState(result.html, result.url);
    const parsed = parseMinutePaperPage(result.html, result.url);
    this.minutePaperStates.set(resolved, {
      url: result.url,
      formState,
      entryAction: parsed._entryAction || null,
      fetchedAt: Date.now(),
    });
    const { _entryAction, ...publicData } = parsed;
    return publicData;
  }

  async submitMinutePaper(targetUrl, answers = {}) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const resolved = resolveAllowedCcsUrl(targetUrl, this.homeUrl || this.lastUrl || CCS_LOGIN_URL);
    let state = this.minutePaperStates.get(resolved);
    if (!state || Date.now() - state.fetchedAt > 10 * 60 * 1000) {
      await this.fetchMinutePaper(resolved);
      state = this.minutePaperStates.get(resolved);
    }
    if (!state || !state.formState || !state.entryAction) {
      throw new Error('送信フォームの状態を取得できませんでした。画面を開き直してください。');
    }

    const buildPostParams = (formState, extraFields, action) => {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(formState.hiddenFields || {})) {
        params.set(k, v);
      }
      if (extraFields) {
        for (const [name, val] of Object.entries(extraFields)) {
          if (val === undefined || val === null) continue;
          if (Array.isArray(val)) {
            params.delete(name);
            for (const item of val) {
              params.append(name, String(item));
            }
          } else if (typeof val === 'boolean') {
            if (val) params.set(name, 'on');
            else params.delete(name);
          } else {
            params.set(name, String(val));
          }
        }
      }
      if (action?.postback) {
        params.set('__EVENTTARGET', action.postback.eventTarget);
        params.set('__EVENTARGUMENT', action.postback.eventArgument || '');
      } else if (action?.submitName) {
        params.set(action.submitName, action.submitValue || '確認画面へ');
      }
      return params;
    };

    // Step 1: Post answers to confirmation screen (ctlInputEntry)
    const step1Params = buildPostParams(state.formState, answers, state.entryAction);
    const step1Res = await this.fetchSubresource(state.formState.actionUrl, {
      method: 'POST',
      referer: state.url,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: step1Params.toString(),
    });
    if (/LOGINCCS\.aspx/i.test(step1Res.url) && step1Res.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }

    const $step1 = cheerio.load(step1Res.html);
    const step1Err = extractMinutePaperError($step1);
    if (step1Err) {
      throw new Error(step1Err);
    }

    // Look for Step 2 confirm/submit button (e.g. ctlKakuninEntry / 登録 / 送信 / 回答)
    const confirmAction = findMinutePaperConfirmAction($step1, step1Res.url);
    let finalRes = step1Res;

    if (confirmAction) {
      const confirmFormState = extractFormState(step1Res.html, step1Res.url);
      const step2Params = buildPostParams(confirmFormState, null, confirmAction);
      finalRes = await this.fetchSubresource(confirmFormState.actionUrl, {
        method: 'POST',
        referer: step1Res.url,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: step2Params.toString(),
      });
      if (/LOGINCCS\.aspx/i.test(finalRes.url) && finalRes.html.includes('ctlLoginPassword')) {
        this.authenticated = false;
        throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
      }
      const $final = cheerio.load(finalRes.html);
      const step2Err = extractMinutePaperError($final);
      if (step2Err) {
        throw new Error(step2Err);
      }
    }

    // Invalidate caches so portal ToDo / survey lists reflect submission
    this.minutePaperStates.delete(resolved);
    this.lastPortalCache = null;
    this.touch();

    const parsedFinal = parseMinutePaperPage(finalRes.html, finalRes.url);
    const { _entryAction, ...publicData } = parsedFinal;
    return {
      ok: true,
      message: '送信が完了しました。',
      form: publicData,
    };
  }

  async fetchCcsFolder(targetUrl = CCS_FOLDER_URL) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const resolved = resolveAllowedCcsUrl(targetUrl || CCS_FOLDER_URL, this.homeUrl || this.lastUrl || CCS_LOGIN_URL);
    const result = await this.fetchSubresource(resolved, {
      method: 'GET',
      referer: this.homeUrl || this.lastUrl || CCS_LOGIN_URL,
    });
    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }
    this.touch();
    return parseCcsFolderPage(result.html, result.url);
  }

  async _finalizeFolderFormSubmit(step1Res, backFolderUrl) {
    if (/LOGINCCS\.aspx/i.test(step1Res.url) && step1Res.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }
    const $step1 = cheerio.load(step1Res.html);
    const err1 = extractCcsFolderError($step1);
    if (err1) {
      throw new Error(err1);
    }

    let finalRes = step1Res;
    if (!/TP15001\.aspx/i.test(step1Res.url)) {
      const confirmAction = findMinutePaperConfirmAction($step1, step1Res.url);
      if (confirmAction) {
        const confirmFormState = extractFormState(step1Res.html, step1Res.url);
        const params = new URLSearchParams();
        for (const [k, v] of Object.entries(confirmFormState.hiddenFields || {})) {
          params.set(k, v);
        }
        if (confirmAction.postback) {
          params.set('__EVENTTARGET', confirmAction.postback.eventTarget);
          params.set('__EVENTARGUMENT', confirmAction.postback.eventArgument || '');
        } else if (confirmAction.submitName) {
          params.set(confirmAction.submitName, confirmAction.submitValue || '登録');
        }
        finalRes = await this.fetchSubresource(confirmFormState.actionUrl, {
          method: 'POST',
          referer: step1Res.url,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
        });
        if (/LOGINCCS\.aspx/i.test(finalRes.url) && finalRes.html.includes('ctlLoginPassword')) {
          this.authenticated = false;
          throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
        }
        const $final = cheerio.load(finalRes.html);
        const err2 = extractCcsFolderError($final);
        if (err2) {
          throw new Error(err2);
        }
      }
    }

    this.touch();
    if (/TP15001\.aspx/i.test(finalRes.url)) {
      return parseCcsFolderPage(finalRes.html, finalRes.url);
    }
    return this.fetchCcsFolder(backFolderUrl || CCS_FOLDER_URL);
  }

  async uploadCcsFolderFile(addFileUrl, { fileName, mimeType, buffer, displayName = '', explanation = '' }, backFolderUrl = CCS_FOLDER_URL) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    if (!addFileUrl) {
      throw new Error('ファイル追加ページのURLが見つかりませんでした。');
    }
    if (!buffer || buffer.length === 0) {
      throw new Error('アップロードするファイルが空です。');
    }
    const resolved = resolveAllowedCcsUrl(addFileUrl, backFolderUrl || CCS_FOLDER_URL);
    const pageRes = await this.fetchSubresource(resolved, {
      method: 'GET',
      referer: backFolderUrl || CCS_FOLDER_URL,
    });
    if (/LOGINCCS\.aspx/i.test(pageRes.url) && pageRes.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }

    const formState = extractFormState(pageRes.html, pageRes.url);
    const formData = new FormData();
    for (const [k, v] of Object.entries(formState.hiddenFields || {})) {
      formData.set(k, v);
    }
    formData.set('__EVENTTARGET', 'ctl00$ContentMain$ctlInputEntry');
    formData.set('__EVENTARGUMENT', '');
    formData.set('ctl00$ContentMain$ctlInputFile$ctlHasFile', '1');
    formData.set('ctl00$ContentMain$ctlInputFile$ctlStorageKey', '');
    formData.set('ctl00$ContentMain$ctlInputDspName', displayName || '');
    formData.set('ctl00$ContentMain$ctlInputExplanation', explanation || '');
    const blob = new Blob([buffer], { type: mimeType || 'application/octet-stream' });
    formData.set('ctl00$ContentMain$ctlInputFile$ctlFile', blob, fileName || 'upload.bin');

    const postRes = await this.fetchSubresource(formState.actionUrl, {
      method: 'POST',
      referer: pageRes.url,
      body: formData,
    });
    return this._finalizeFolderFormSubmit(postRes, backFolderUrl);
  }

  async createCcsFolderDir(addFolderUrl, { name, explanation = '' }, backFolderUrl = CCS_FOLDER_URL) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    if (!addFolderUrl) {
      throw new Error('フォルダ作成ページのURLが見つかりませんでした。');
    }
    if (!name || !name.trim()) {
      throw new Error('フォルダ名を入力してください。');
    }
    const resolved = resolveAllowedCcsUrl(addFolderUrl, backFolderUrl || CCS_FOLDER_URL);
    const pageRes = await this.fetchSubresource(resolved, {
      method: 'GET',
      referer: backFolderUrl || CCS_FOLDER_URL,
    });
    if (/LOGINCCS\.aspx/i.test(pageRes.url) && pageRes.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }

    const formState = extractFormState(pageRes.html, pageRes.url);
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(formState.hiddenFields || {})) {
      params.set(k, v);
    }
    params.set('__EVENTTARGET', 'ctl00$ContentMain$ctlInputEntry');
    params.set('__EVENTARGUMENT', '');
    params.set('ctl00$ContentMain$ctlInputDspName', name.trim());
    params.set('ctl00$ContentMain$ctlInputExplanation', explanation || '');

    const postRes = await this.fetchSubresource(formState.actionUrl, {
      method: 'POST',
      referer: pageRes.url,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    return this._finalizeFolderFormSubmit(postRes, backFolderUrl);
  }

  async deleteCcsFolderItems(folderUrl, checkboxNames = []) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const targets = (Array.isArray(checkboxNames) ? checkboxNames : [checkboxNames]).filter(Boolean);
    if (targets.length === 0) {
      throw new Error('削除する項目が選択されていません。');
    }
    const resolved = resolveAllowedCcsUrl(folderUrl || CCS_FOLDER_URL, this.homeUrl || this.lastUrl || CCS_LOGIN_URL);
    const pageRes = await this.fetchSubresource(resolved, {
      method: 'GET',
      referer: this.homeUrl || this.lastUrl || CCS_LOGIN_URL,
    });
    if (/LOGINCCS\.aspx/i.test(pageRes.url) && pageRes.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }

    const $ = cheerio.load(pageRes.html);
    const deleteTarget =
      parsePostbackCall(
        $('#ctl00_ContentMain_ctlTopNavigationDeleteButton').attr('href') ||
          $('#ctl00_ContentMain_ctlBottomNavigationDeleteButton').attr('href') ||
          ''
      )?.eventTarget || 'ctl00$ContentMain$ctlTopNavigationDeleteButton';

    const formState = extractFormState(pageRes.html, pageRes.url);
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(formState.hiddenFields || {})) {
      params.set(k, v);
    }
    params.set('__EVENTTARGET', deleteTarget);
    params.set('__EVENTARGUMENT', '');
    for (const cbName of targets) {
      params.set(cbName, 'on');
    }

    const postRes = await this.fetchSubresource(formState.actionUrl, {
      method: 'POST',
      referer: pageRes.url,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    return this._finalizeFolderFormSubmit(postRes, resolved);
  }

  async createCcsFolderLink(addLinkUrl, { url, name = '', explanation = '' }, backFolderUrl = CCS_FOLDER_URL) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    if (!addLinkUrl) {
      throw new Error('リンク作成ページのURLが見つかりませんでした。');
    }
    if (!url || !url.trim()) {
      throw new Error('URLを入力してください。');
    }
    const resolved = resolveAllowedCcsUrl(addLinkUrl, backFolderUrl || CCS_FOLDER_URL);
    const pageRes = await this.fetchSubresource(resolved, {
      method: 'GET',
      referer: backFolderUrl || CCS_FOLDER_URL,
    });
    if (/LOGINCCS\.aspx/i.test(pageRes.url) && pageRes.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }

    const formState = extractFormState(pageRes.html, pageRes.url);
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(formState.hiddenFields || {})) {
      params.set(k, v);
    }
    params.set('__EVENTTARGET', 'ctl00$ContentMain$ctlInputEntry');
    params.set('__EVENTARGUMENT', '');
    params.set('ctl00$ContentMain$ctlInputLinkUrl', url.trim());
    params.set('ctl00$ContentMain$ctlInputDspName', name.trim());
    params.set('ctl00$ContentMain$ctlInputExplanation', explanation || '');

    const postRes = await this.fetchSubresource(formState.actionUrl, {
      method: 'POST',
      referer: pageRes.url,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    return this._finalizeFolderFormSubmit(postRes, backFolderUrl);
  }

  async deleteCcsFolderItems(folderUrl, checkboxNames = []) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const targets = (Array.isArray(checkboxNames) ? checkboxNames : [checkboxNames]).filter(Boolean);
    if (targets.length === 0) {
      throw new Error('削除する項目が選択されていません。');
    }
    const resolved = resolveAllowedCcsUrl(folderUrl || CCS_FOLDER_URL, this.homeUrl || this.lastUrl || CCS_LOGIN_URL);
    const pageRes = await this.fetchSubresource(resolved, {
      method: 'GET',
      referer: this.homeUrl || this.lastUrl || CCS_LOGIN_URL,
    });
    if (/LOGINCCS\.aspx/i.test(pageRes.url) && pageRes.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }

    const $ = cheerio.load(pageRes.html);
    const deleteTarget =
      parsePostbackCall(
        $('#ctl00_ContentMain_ctlTopNavigationDeleteButton').attr('href') ||
          $('#ctl00_ContentMain_ctlBottomNavigationDeleteButton').attr('href') ||
          ''
      )?.eventTarget || 'ctl00$ContentMain$ctlTopNavigationDeleteButton';

    const formState = extractFormState(pageRes.html, pageRes.url);
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(formState.hiddenFields || {})) {
      params.set(k, v);
    }
    params.set('__EVENTTARGET', deleteTarget);
    params.set('__EVENTARGUMENT', '');
    for (const cbName of targets) {
      params.set(cbName, 'on');
    }

    const postRes = await this.fetchSubresource(formState.actionUrl, {
      method: 'POST',
      referer: pageRes.url,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    return this._finalizeFolderFormSubmit(postRes, resolved);
  }

  async fetchCourseDetail(targetUrl) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    const resolved = resolveAllowedCcsUrl(targetUrl, this.homeUrl || this.lastUrl || CCS_LOGIN_URL);
    const result = await this.fetchSubresource(resolved, {
      method: 'GET',
      referer: this.homeUrl || this.lastUrl || CCS_LOGIN_URL,
    });
    if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }
    this.touch();
    return parseCourseDetailPage(result.html, result.url);
  }

  async _submitCalendarButton(state, buttonName) {
    if (!state?.formState) {
      throw new Error('カレンダーの画面状態を取得できませんでした。');
    }
    const $ = cheerio.load(state.html);
    const buttonId = buttonName.replace(/\$/g, '_');
    const $btn = $(`#${buttonId}, [name="${buttonName}"], a[href*="${buttonName}"]`).first();
    if (!$btn.length) {
      throw new Error('指定された月への移動ボタンが見つかりません。');
    }
    const pb = parsePostbackCall($btn.attr('href') || $btn.attr('onclick') || '');
    const isSubmitInput = !pb && $btn.is('input[type="submit"], button[type="submit"]');
    const extraFields = isSubmitInput ? { [buttonName]: $btn.attr('value') || '' } : {};
    const eventTarget = pb ? pb.eventTarget : isSubmitInput ? '' : buttonName;
    const eventArgument = pb ? pb.eventArgument : '';
    const stepResult = await this.submitFormAction(
      state.formState,
      eventTarget,
      eventArgument,
      state.pageUrl,
      extraFields,
      false
    );
    if (/LOGINCCS\.aspx/i.test(stepResult.url) && stepResult.html.includes('ctlLoginPassword')) {
      this.authenticated = false;
      throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
    }
    const parsed = parseCalendarPage(stepResult.html, stepResult.url);
    return {
      parsed,
      state: {
        ym: parsed.ym,
        pageUrl: stepResult.url,
        html: stepResult.html,
        formState: extractFormState(stepResult.html, stepResult.url),
      },
    };
  }

  async fetchCalendar(targetYm = null) {
    if (!this.authenticated) {
      throw new Error('CCSにログインしていません。');
    }
    const normalizedYm = targetYm ? String(targetYm).trim() : null;
    if (normalizedYm && !/^\d{6}$/.test(normalizedYm)) {
      throw new Error('年月の形式が不正です（YYYYMM形式で指定してください）。');
    }

    let currentParsed = null;
    if (!normalizedYm || !this.calendarState?.formState) {
      const result = await this.fetchSubresource(CCS_CALENDAR_URL, {
        headers: { Referer: this.lastPortalUrl || CCS_ORIGIN },
      });
      if (/LOGINCCS\.aspx/i.test(result.url) && result.html.includes('ctlLoginPassword')) {
        this.authenticated = false;
        throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
      }
      currentParsed = parseCalendarPage(result.html, result.url);
      this.calendarState = {
        ym: currentParsed.ym,
        pageUrl: result.url,
        html: result.html,
        formState: extractFormState(result.html, result.url),
      };
    }

    if (!normalizedYm || this.calendarState.ym === normalizedYm) {
      if (!currentParsed) {
        currentParsed = parseCalendarPage(this.calendarState.html, this.calendarState.pageUrl);
      }
      this.touch();
      return currentParsed;
    }

    const curYear = Number(this.calendarState.ym.slice(0, 4));
    const curMonth = Number(this.calendarState.ym.slice(4, 6));
    const targetYear = Number(normalizedYm.slice(0, 4));
    const targetMonth = Number(normalizedYm.slice(4, 6));
    if (targetMonth < 1 || targetMonth > 12) {
      throw new Error('月の指定が範囲外です。');
    }

    const diffMonths = (targetYear - curYear) * 12 + (targetMonth - curMonth);
    if (Math.abs(diffMonths) > 12) {
      throw new Error('前後12ヶ月を超える月は一度に移動できません。');
    }

    const buttonName =
      diffMonths > 0 ? 'ctl00$ContentMain$ctlBtnNextMonth' : 'ctl00$ContentMain$ctlBtnLastMonth';

    for (let step = 0; step < Math.abs(diffMonths); step++) {
      let stepped;
      try {
        stepped = await this._submitCalendarButton(this.calendarState, buttonName);
      } catch (err) {
        // Re-seed from fresh GET once if ViewState went stale
        if (step === 0) {
          const fresh = await this.fetchSubresource(CCS_CALENDAR_URL, {
            headers: { Referer: this.lastPortalUrl || CCS_ORIGIN },
          });
          if (/LOGINCCS\.aspx/i.test(fresh.url) && fresh.html.includes('ctlLoginPassword')) {
            this.authenticated = false;
            throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
          }
          const freshParsed = parseCalendarPage(fresh.html, fresh.url);
          this.calendarState = {
            ym: freshParsed.ym,
            pageUrl: fresh.url,
            html: fresh.html,
            formState: extractFormState(fresh.html, fresh.url),
          };
          stepped = await this._submitCalendarButton(this.calendarState, buttonName);
        } else {
          throw err;
        }
      }
      this.calendarState = stepped.state;
      currentParsed = stepped.parsed;
      if (currentParsed.ym === normalizedYm) break;
    }

    this.touch();
    return currentParsed;
  }

  async downloadFile(targetUrl) {
    if (!this.authenticated) {
      throw new Error('ログインセッションがありません。');
    }
    let currentUrl = resolveAllowedCcsUrl(targetUrl, this.homeUrl || this.lastUrl || CCS_LOGIN_URL);
    let referer = CCS_MESSAGE_FOLDER_URLS.all;

    for (let hop = 0; hop <= 5; hop++) {
      const reqHeaders = {
        'User-Agent': USER_AGENT,
        Referer: referer,
      };
      const cookieStr = this._cookieHeader();
      if (cookieStr) {
        reqHeaders.Cookie = cookieStr;
      }

      let res;
      try {
        res = await fetch(currentUrl, {
          method: 'GET',
          headers: reqHeaders,
          redirect: 'manual',
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
      } catch (err) {
        if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
          throw new Error('ファイルのダウンロードがタイムアウトしました。');
        }
        throw err;
      }

      this._absorbSetCookies(res.headers);

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new Error('リダイレクト先が不明です。');
        }
        referer = currentUrl;
        currentUrl = resolveAllowedCcsUrl(location, currentUrl);
        continue;
      }

      if (/LOGINCCS\.aspx/i.test(currentUrl)) {
        this.authenticated = false;
        throw new Error('CCSのセッションが期限切れになりました。再度ログインしてください。');
      }

      if (!res.ok) {
        throw new Error(`ファイルの取得に失敗しました (${res.status})。`);
      }

      const contentLength = Number.parseInt(res.headers.get('content-length') || '0', 10);
      if (Number.isFinite(contentLength) && contentLength > MAX_DOWNLOAD_BYTES) {
        throw new Error('ファイルサイズが上限（25MB）を超えています。公式CCSから直接ダウンロードしてください。');
      }

      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.byteLength > MAX_DOWNLOAD_BYTES) {
        throw new Error('ファイルサイズが上限（25MB）を超えています。公式CCSから直接ダウンロードしてください。');
      }

      this.touch();
      return {
        buffer,
        contentType: res.headers.get('content-type') || 'application/octet-stream',
        contentDisposition: res.headers.get('content-disposition') || '',
      };
    }

    throw new Error('ダウンロードのリダイレクト回数が上限を超えました。');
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

function extractOnclickUrl(onclick, pageUrl) {
  if (!onclick) return null;
  const patterns = [
    /(?:window\.open|location\.href\s*=|window\.location(?:\.href)?\s*=|location\.replace)\s*\(?\s*['"]([^'"]+)['"]/i,
    /['"]([^'"]*\.aspx(?:\?[^'"]*)?)['"]/i,
  ];
  for (const re of patterns) {
    const m = onclick.match(re);
    if (!m?.[1]) continue;
    const raw = m[1].trim();
    if (!raw || raw.startsWith('#') || /^(?:javascript|about|mailto|tel):/i.test(raw)) continue;
    try {
      return resolveAllowedCcsUrl(raw, pageUrl);
    } catch {
      return null;
    }
  }
  return null;
}

function extractActionFromElement($, $el, pageUrl) {
  if (!$el || !$el.length) return { url: null, postback: null, blockedExternal: false };
  const href = ($el.attr('href') || '').trim();
  const onclick = ($el.attr('onclick') || '').trim();

  let postback = parsePostbackCall(href) || parsePostbackCall(onclick);
  let url = null;
  let blockedExternal = false;

  if (href && !href.startsWith('#') && !/^javascript:/i.test(href)) {
    try {
      url = resolveAllowedCcsUrl(href, pageUrl);
    } catch {
      blockedExternal = true;
    }
  }

  if (!url && !postback && onclick) {
    url = extractOnclickUrl(onclick, pageUrl);
  }

  if (!url && !postback) {
    const tag = ($el.get(0)?.tagName || '').toLowerCase();
    const type = ($el.attr('type') || '').toLowerCase();
    const name = $el.attr('name');
    if (name && ((tag === 'input' && (type === 'submit' || type === 'image')) || (tag === 'button' && (type === 'submit' || !type)))) {
      postback = {
        eventTarget: `__SUBMIT__:${name}`,
        eventArgument: $el.attr('value') ?? '',
      };
    }
  }

  return { url, postback, blockedExternal };
}

function extractCellLines($, cellEl) {
  const parts = [];
  const walk = (node) => {
    if (!node) return;
    if (node.type === 'text') {
      parts.push(node.data || '');
      return;
    }
    const tag = (node.tagName || '').toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'noscript') return;
    if (tag === 'br') {
      parts.push('\n');
      return;
    }
    const isBlock = tag === 'div' || tag === 'p' || tag === 'li' || tag === 'tr' || /^h[1-6]$/.test(tag);
    if (isBlock) parts.push('\n');
    for (const child of node.children || []) {
      walk(child);
    }
    if (isBlock) parts.push('\n');
    if (tag === 'span') parts.push(' ');
  };
  walk(cellEl);
  return parts
    .join('')
    .split(/\n+/)
    .map((line) => cleanText(line))
    .filter(Boolean);
}

function buildTableGrid($, $table, pageUrl) {
  const grid = [];
  const trs = $table.children('thead, tbody, tfoot').children('tr').add($table.children('tr'));
  trs.each((rIdx, tr) => {
    if (!grid[rIdx]) grid[rIdx] = [];
    let cIdx = 0;
    $(tr)
      .children('th, td')
      .each((_, cell) => {
        while (grid[rIdx][cIdx]) cIdx++;
        const $cell = $(cell);
        const rowspan = Math.min(20, Math.max(1, Number.parseInt($cell.attr('rowspan') || '1', 10) || 1));
        const colspan = Math.min(20, Math.max(1, Number.parseInt($cell.attr('colspan') || '1', 10) || 1));
        const lines = extractCellLines($, cell);
        const text = cleanText(lines.join(' '));
        const anchor = $cell.find('a, input[type="button"], input[type="submit"], button').first();
        const action = extractActionFromElement($, anchor, pageUrl);
        const cellData = {
          text,
          lines,
          isHeader: cell.tagName?.toLowerCase() === 'th',
          url: action.url,
          postback: action.postback,
        };
        for (let dr = 0; dr < rowspan; dr++) {
          if (!grid[rIdx + dr]) grid[rIdx + dr] = [];
          for (let dc = 0; dc < colspan; dc++) {
            if (!grid[rIdx + dr][cIdx + dc]) {
              grid[rIdx + dr][cIdx + dc] = { ...cellData, isSpanned: dr > 0 || dc > 0 };
            }
          }
        }
        cIdx += colspan;
      });
  });
  return grid;
}

function parseDayKey(text) {
  const t = cleanText(text);
  if (!t || t.length > 16) return null;
  if (/^(?:月(?:曜|曜日)?|MON(?:DAY)?)$/i.test(t) || /(?:^|[\s(])月(?:曜日?)?(?:$|[\s)])/.test(t)) return 'mon';
  if (/^(?:火(?:曜|曜日)?|TUE(?:SDAY)?)$/i.test(t) || /(?:^|[\s(])火(?:曜日?)?(?:$|[\s)])/.test(t)) return 'tue';
  if (/^(?:水(?:曜|曜日)?|WED(?:NESDAY)?)$/i.test(t) || /(?:^|[\s(])水(?:曜日?)?(?:$|[\s)])/.test(t)) return 'wed';
  if (/^(?:木(?:曜|曜日)?|THU(?:RSDAY)?)$/i.test(t) || /(?:^|[\s(])木(?:曜日?)?(?:$|[\s)])/.test(t)) return 'thu';
  if (/^(?:金(?:曜|曜日)?|FRI(?:DAY)?)$/i.test(t) || /(?:^|[\s(])金(?:曜日?)?(?:$|[\s)])/.test(t)) return 'fri';
  if (/^(?:土(?:曜|曜日)?|SAT(?:URDAY)?)$/i.test(t) || /(?:^|[\s(])土(?:曜日?)?(?:$|[\s)])/.test(t)) return 'sat';
  if (/^(?:日(?:曜|曜日)?|SUN(?:DAY)?)$/i.test(t) || /(?:^|[\s(])日(?:曜日?)?(?:$|[\s)])/.test(t)) return 'sun';
  return null;
}

function normalizeFullwidth(str) {
  return (str || '')
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/Ⅰ/g, '1')
    .replace(/Ⅱ/g, '2')
    .replace(/Ⅲ/g, '3')
    .replace(/Ⅳ/g, '4')
    .replace(/Ⅴ/g, '5')
    .replace(/Ⅵ/g, '6');
}

function parsePeriodNumber(text) {
  const t = normalizeFullwidth(cleanText(text));
  if (!t || t.length > 32) return null;
  const direct = t.match(/^(?:第)?([1-6])(?:限|時限|校時|コマ)?(?:\s|$|[\(（~～\-])/);
  if (direct) return Number(direct[1]);
  const timeMatch = t.match(/\b(0?[9]|1[0-8]):([0-5]\d)/);
  if (timeMatch) {
    const hm = `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
    if (hm.startsWith('09:')) return 1;
    if (hm.startsWith('10:') || hm.startsWith('11:')) return 2;
    if (hm.startsWith('13:')) return 3;
    if (hm.startsWith('14:') || hm.startsWith('15:')) return 4;
    if (hm.startsWith('16:') || hm.startsWith('17:')) return 5;
    if (hm.startsWith('18:') || hm.startsWith('19:')) return 6;
  }
  return null;
}

const ROOM_PATTERN =
  /(?:曙|翼|希|クライン|チャペル|体育|実習|演習|講義|教室|PC|日比野|大宝|館\s*\d*|[A-Z]?\d{3,4}[A-Z]?号?室?)/;

function isEmptyCourseText(text) {
  const t = cleanText(text);
  if (!t) return true;
  if (/^[-―—－×・.\s/]+$/.test(t)) return true;
  if (/^(?:空き|空きコマ|未登録|登録なし|授業なし|履修なし|なし)$/i.test(t)) return true;
  return false;
}

function inferCampus(room) {
  if (/希|大宝|たいほう/.test(room)) return 'たいほう';
  if (/日比野|ひびの/.test(room)) return 'ひびの';
  if (/しろとり|曙|翼|クライン|チャペル/.test(room)) return 'しろとり';
  return '名古屋キャンパス';
}

function parseCourseCellLines(rawLines, day, period, url, postback) {
  const lines = rawLines
    .map((l) => l.replace(/^[1-6１-６](?:限|時限|校時)\s*/, '').trim())
    .filter((l) => l && !isEmptyCourseText(l));

  if (lines.length === 0) return null;

  // Split single-line packed cells if separated by '/' or '｜' or multiple spaces
  const expandedLines = [];
  for (const line of lines) {
    if (lines.length === 1 && /\s{2,}|[｜|\/／]/.test(line)) {
      for (const part of line.split(/\s{2,}|[｜|\/／]/)) {
        const p = cleanText(part);
        if (p) expandedLines.push(p);
      }
    } else {
      expandedLines.push(line);
    }
  }

  let code = '';
  let credits = 2;
  let room = '';
  let instructor = '';
  const remaining = [];

  for (const line of expandedLines) {
    const credMatch = line.match(/(\d+(?:\.\d+)?)\s*単位/);
    if (credMatch) {
      credits = Number(credMatch[1]) || 2;
      const stripped = cleanText(line.replace(credMatch[0], ''));
      if (!stripped) continue;
    }

    if (!code && /^[A-Z]{2,6}-?\d{2,4}[A-Z]?$/i.test(line)) {
      code = line.toUpperCase();
      continue;
    }

    if (remaining.length > 0 && !room && ROOM_PATTERN.test(line) && line.length <= 28) {
      room = line.replace(/^(?:教室[:：\s]*)/, '');
      continue;
    }

    if (
      remaining.length > 0 &&
      !instructor &&
      (/(?:先生|教授|准教授|講師|担当)$/.test(line) ||
        (/^[一-龥ぁ-んァ-ヶーA-Za-z.\s]{2,16}$/.test(line) && !ROOM_PATTERN.test(line) && !/\d/.test(line)))
    ) {
      instructor = line.replace(/^(?:担当[:：\s]*)/, '').replace(/(?:先生|教授|准教授|講師)$/, '').trim() || line;
      continue;
    }

    remaining.push(line);
  }

  let title = remaining[0] || expandedLines[0];
  if (!title || isEmptyCourseText(title)) return null;

  // If still single line like "現代社会学 佐藤 曙201", extract trailing room/instructor
  if (expandedLines.length === 1 && /\s+/.test(title)) {
    const tokens = title.split(/\s+/);
    if (tokens.length >= 2 && ROOM_PATTERN.test(tokens[tokens.length - 1])) {
      room = tokens.pop() || room;
      if (tokens.length >= 2 && !/\d/.test(tokens[tokens.length - 1]) && tokens[tokens.length - 1].length <= 10) {
        instructor = tokens.pop() || instructor;
      }
      title = tokens.join(' ');
    }
  }

  title = title.replace(/^(?:科目名[:：\s]*)/, '').trim();
  if (!title || isEmptyCourseText(title) || parseDayKey(title) || parsePeriodNumber(title) !== null) {
    return null;
  }

  const times = NGU_PERIOD_TIMES[period] || NGU_PERIOD_TIMES[1];
  return {
    id: `live-${day}-${period}-${title.slice(0, 24)}`,
    day,
    period,
    startTime: times.start,
    endTime: times.end,
    title: title.slice(0, 80),
    code: code || `CCS-${day.toUpperCase()}${period}`,
    instructor: instructor || '担当教員',
    campus: inferCampus(room),
    room: room || '教室未定',
    credits,
    attendanceRate: 0,
    attendedCount: 0,
    totalSessions: 0,
    status: 'normal',
    syllabusSummary: '',
    materials: [],
    url: url || null,
    postback: postback || null,
  };
}

export function extractCoursesFromHtml(html, pageUrl) {
  const $ = cheerio.load(html);
  const courses = [];
  const seen = new Set();

  const pushCourse = (course) => {
    if (!course) return;
    const key = `${course.day}|${course.period}|${course.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    courses.push(course);
  };

  // Strategy 0: NGU CCS2 flex-list timetable (#ctl00_ContentMain_ctlGridJikan)
  const flexRows = $(
    '#ctl00_ContentMain_ctlGridJikan ul.flex-list > li.flex-row:not(.flex-row-header), .grid_list ul.flex-list > li.flex-row:not(.flex-row-header)'
  );
  let foundFlex = 0;
  flexRows.each((_, rowEl) => {
    const $row = $(rowEl);
    const youbiText = cleanText($row.find('.flex-item.youbiname .flex-cell-value').text());
    const jigenText = cleanText($row.find('.flex-item.jigenname .flex-cell-value').text());
    const $kamokuVal = $row.find('.flex-item.kamokuname .flex-cell-value').first();
    if (!$kamokuVal.length) return;

    const day = parseDayKey(youbiText);
    const period = parsePeriodNumber(jigenText);
    const title = cleanText($kamokuVal.text());
    if (!day || !period || !title || isEmptyCourseText(title)) return;

    const $kamokuLink = $kamokuVal.find('a').first();
    const action = extractActionFromElement($, $kamokuLink, pageUrl);
    const category = cleanText($row.find('.flex-item.kamoku_bunrui_rname .flex-cell-value').text());
    const instructor = cleanText($row.find('.flex-item.tantoname .flex-cell-value').text()) || '担当教員';
    const room = normalizeFullwidth(cleanText($row.find('.flex-item.kyousitu .flex-cell-value').text())) || '教室未定';
    const creditsRaw = Number.parseFloat(
      normalizeFullwidth(cleanText($row.find('.flex-item.tani .flex-cell-value').text()))
    );
    const credits = Number.isFinite(creditsRaw) && creditsRaw > 0 ? creditsRaw : 2;

    let attendedCount = 0;
    let totalSessions = 0;
    let attendanceRate = 0;
    const syuText = normalizeFullwidth(cleanText($row.find('.flex-item.syucnt .flex-cell-value').text()));
    const syuMatch = syuText.match(/(\d+)\s*\/\s*(\d+)/);
    if (syuMatch) {
      attendedCount = Number(syuMatch[1]);
      totalSessions = Number(syuMatch[2]);
      attendanceRate = totalSessions > 0 ? Math.round((attendedCount / totalSessions) * 100) : 0;
    }

    let status = 'normal';
    let statusNote;
    $row.find('.flex-item.infoicons img').each((__, imgEl) => {
      const src = ($(imgEl).attr('src') || '').toLowerCase();
      if (!src || src.includes('nonactive')) return;
      if (src.includes('kyuko')) {
        status = 'cancelled';
        statusNote = '休講情報あり';
      } else if (src.includes('hoko') && !statusNote) {
        statusNote = '補講情報あり';
      }
    });

    const summaryParts = [];
    if (category) summaryParts.push(`分類: ${category}`);
    const rep = cleanText($row.find('.flex-item.repanscnt .flex-cell-value').text());
    const enq = cleanText($row.find('.flex-item.enqanscnt .flex-cell-value').text());
    const stest = cleanText($row.find('.flex-item.stestkekka .flex-cell-value').text());
    if (rep) summaryParts.push(`レポート: ${rep}`);
    if (enq) summaryParts.push(`MinutePaper: ${enq}`);
    if (stest) summaryParts.push(`小テスト: ${stest}`);

    const buildItem = (d, p) => {
      const times = NGU_PERIOD_TIMES[p] || NGU_PERIOD_TIMES[1];
      return {
        id: `live-${d}-${p}-${title.slice(0, 24)}`,
        day: d,
        period: p,
        startTime: times.start,
        endTime: times.end,
        title: title.slice(0, 80),
        code: category || `CCS-${d.toUpperCase()}${p}`,
        instructor,
        campus: inferCampus(room),
        room,
        credits,
        attendanceRate,
        attendedCount,
        totalSessions,
        status,
        statusNote,
        syllabusSummary: summaryParts.join(' / '),
        materials: [],
        url: action.url,
        postback: action.postback,
      };
    };

    pushCourse(buildItem(day, period));
    foundFlex++;

    const pairText = normalizeFullwidth(cleanText($row.find('.flex-item.pyoubijigen .flex-cell-value').text()));
    const pairMatch = pairText.match(/([月火水木金土日])\s*([1-6])/);
    if (pairMatch) {
      const pairDay = parseDayKey(pairMatch[1]);
      const pairPeriod = Number(pairMatch[2]);
      if (pairDay && pairPeriod) {
        pushCourse(buildItem(pairDay, pairPeriod));
      }
    }
  });

  if (foundFlex > 0) {
    return courses;
  }

  // Strategy 1 & 2: Innermost data tables (standard & transposed weekly grids)
  $('table').each((_, tbl) => {
    const $tbl = $(tbl);
    if ($tbl.find('table').length > 0) return;
    const grid = buildTableGrid($, $tbl, pageUrl);
    if (grid.length < 2) return;

    // Strategy 1: Header row has weekdays (mon..sat), rows have periods (1..6)
    let foundInTable = 0;
    for (let hr = 0; hr < Math.min(3, grid.length); hr++) {
      const dayCols = new Map();
      const row = grid[hr] || [];
      for (let c = 0; c < row.length; c++) {
        const day = parseDayKey(row[c]?.text || '');
        if (day && !Array.from(dayCols.values()).includes(day)) {
          dayCols.set(c, day);
        }
      }
      if (dayCols.size < 3) continue;

      for (let r = hr + 1; r < grid.length; r++) {
        const dataRow = grid[r] || [];
        let period = null;
        for (let lc = 0; lc < Math.min(2, dataRow.length); lc++) {
          if (dayCols.has(lc)) continue;
          period = parsePeriodNumber(dataRow[lc]?.text || '');
          if (period) break;
        }
        if (!period) continue;

        for (const [colIdx, day] of dayCols.entries()) {
          const cell = dataRow[colIdx];
          if (!cell || cell.isSpanned || isEmptyCourseText(cell.text)) continue;
          const course = parseCourseCellLines(cell.lines, day, period, cell.url, cell.postback);
          if (course) {
            pushCourse(course);
            foundInTable++;
          }
        }
      }
      if (foundInTable > 0) break;
    }

    if (foundInTable > 0) return;

    // Strategy 2: Transposed grid (header row has periods 1..6, rows have weekdays mon..sat)
    for (let hr = 0; hr < Math.min(3, grid.length); hr++) {
      const periodCols = new Map();
      const row = grid[hr] || [];
      for (let c = 0; c < row.length; c++) {
        const p = parsePeriodNumber(row[c]?.text || '');
        if (p && !Array.from(periodCols.values()).includes(p)) {
          periodCols.set(c, p);
        }
      }
      if (periodCols.size < 3) continue;

      for (let r = hr + 1; r < grid.length; r++) {
        const dataRow = grid[r] || [];
        let day = null;
        for (let lc = 0; lc < Math.min(2, dataRow.length); lc++) {
          if (periodCols.has(lc)) continue;
          day = parseDayKey(dataRow[lc]?.text || '');
          if (day) break;
        }
        if (!day) continue;

        for (const [colIdx, period] of periodCols.entries()) {
          const cell = dataRow[colIdx];
          if (!cell || cell.isSpanned || isEmptyCourseText(cell.text)) continue;
          const course = parseCourseCellLines(cell.lines, day, period, cell.url, cell.postback);
          if (course) {
            pushCourse(course);
          }
        }
      }
      if (courses.length > 0) break;
    }
  });

  // Strategy 3: List/row fallback (e.g. "月1限 現代社会学 曙201")
  if (courses.length === 0) {
    const dayMap = { 月: 'mon', 火: 'tue', 水: 'wed', 木: 'thu', 金: 'fri', 土: 'sat', 日: 'sun' };
    $('tr, li').each((_, el) => {
      const $el = $(el);
      if ($el.find('table').length > 0) return;
      const text = cleanText($el.text());
      if (text.length < 6 || text.length > 220) return;
      const m = text.match(/([月火水木金土日])(?:曜日?)?\s*[・･\/\-]?\s*([1-6１-６])(?:限|時限|校時)/);
      if (!m) return;
      const day = dayMap[m[1]];
      const period = Number(normalizeFullwidth(m[2]));
      if (!day || !period) return;
      const anchor = $el.find('a').first();
      const action = extractActionFromElement($, anchor, pageUrl);
      const rest = cleanText(text.replace(m[0], ''));
      if (!rest) return;
      const lines = extractCellLines($, el)
        .map((l) => cleanText(l.replace(m[0], '')))
        .filter(Boolean);
      const course = parseCourseCellLines(
        lines.length > 0 ? lines : [rest],
        day,
        period,
        action.url,
        action.postback
      );
      if (course) pushCourse(course);
    });
  }

  return courses;
}

function isUrgentDate(dateStr) {
  const m = normalizeFullwidth(dateStr || '').match(/(20\d{2})[\/.-](\d{1,2})[\/.-](\d{1,2})/);
  if (!m) return false;
  const due = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59);
  const diffDays = (due.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  return diffDays >= -1 && diffDays <= 7;
}

function isSurveyTodoRow(category, subject) {
  return /アンケート|理解度調査|Minute\s*Paper/i.test(category || '') || /アンケート/.test(subject || '');
}

function parseTodoRow($, $row, pageUrl) {
  const $courseVal = $row.find('.flex-item.todokamoku .flex-cell-value').first();
  const courseLines = $courseVal.length ? extractCellLines($, $courseVal.get(0)) : [];
  const courseTitle = normalizeFullwidth(cleanText(courseLines.join(' ') || $courseVal.text()));
  const $catVal = $row.find('.flex-item.category .flex-cell-value').first();
  const category = cleanText($catVal.text() || $catVal.find('img').attr('alt'));
  const startDate = cleanText($row.find('.flex-item.todostdate .flex-cell-value').text());
  const endDate = cleanText($row.find('.flex-item.todoeddate .flex-cell-value').text());
  const subject = cleanText($row.find('.flex-item.todokenmei .flex-cell-value').text());
  const content = cleanText($row.find('.flex-item.todonaiyou .flex-cell-value').text());
  const $link = $row.find('.flex-item.todokenmei a, .flex-item.todokamoku a, a').first();
  const action = extractActionFromElement($, $link, pageUrl);
  return { courseTitle, category, startDate, endDate, subject, content, action };
}

export function extractSurveysFromHtml(html, pageUrl) {
  const $ = cheerio.load(html);
  const surveys = [];
  const seen = new Set();

  // 1. NGU CCS Top Page questionnaire section
  const $leftCol = $('#ctl00_ContentMain_ctlLeftColumn');
  if ($leftCol.length > 0) {
    $leftCol.find('section.top-class li.top-list__item').each((_, el) => {
      const $el = $(el);
      const $a = $el.find('a').first();
      const action = extractActionFromElement($, $a, pageUrl);
      const text = cleanText($el.text());
      if (!text || text.length < 4) return;
      const dateMatch = text.match(/(\d{1,2}\/\d{1,2}(?:まで)?)/);
      const title = cleanText(text.replace(dateMatch?.[0] || '', '')) || text;
      const key = `${action.url || ''}|アンケート|${title}`;
      if (!title || seen.has(key)) return;
      seen.add(key);
      surveys.push({
        id: `live-survey-${surveys.length + 1}`,
        title: title.slice(0, 120),
        courseTitle: 'アンケート',
        dueDate: dateMatch ? dateMatch[1] : '',
        dueLabel: dateMatch ? dateMatch[1] : '回答待ち',
        urgent: true,
        completed: false,
        url: action.url,
        postback: action.postback,
      });
    });
  }

  // 2. NGU CCS TODO flex-list rows that are questionnaires / 理解度調査 / MinutePapers
  const $todoContainer = $('#ctl00_ContentMain_ctlTabelTodo, [id*="Todo"].grid_list');
  if ($todoContainer.length > 0) {
    $todoContainer.find('ul.flex-list > li.flex-row:not(.flex-row-header)').each((_, rowEl) => {
      const { courseTitle: rawCourse, category, startDate, endDate, subject, content, action } = parseTodoRow(
        $,
        $(rowEl),
        pageUrl
      );

      if (!isSurveyTodoRow(category, subject)) return;
      const title = subject || content.slice(0, 80);
      const courseLabel = rawCourse
        ? `${rawCourse}${category ? ` · ${category}` : ''}`
        : category || 'アンケート';
      const key = `${action.url || ''}|${category}|${rawCourse}|${title}`;
      if (!title || seen.has(key)) return;
      seen.add(key);

      const dueDate = endDate || startDate;
      const dueLabel = endDate ? `${endDate.replace(/^20\d{2}\//, '')} まで` : category || '回答待ち';
      const urgent =
        isUrgentDate(endDate) ||
        /本日|今日|明日|締切|緊急|未回答/.test(`${subject} ${content} ${category}`);

      surveys.push({
        id: `live-survey-${surveys.length + 1}`,
        title: title.slice(0, 120),
        courseTitle: courseLabel.slice(0, 60),
        dueDate,
        dueLabel,
        urgent,
        completed: false,
        url: action.url,
        postback: action.postback,
      });
    });
  }

  return surveys.slice(0, 30);
}

export function extractAssignmentsFromHtml(html, pageUrl) {
  const $ = cheerio.load(html);
  const assignments = [];
  const seen = new Set();

  // Priority 1: NGU CCS TODO flex-list (#ctl00_ContentMain_ctlTabelTodo) excluding surveys
  const $todoContainer = $('#ctl00_ContentMain_ctlTabelTodo, [id*="Todo"].grid_list');
  const hasTodoGrid = $todoContainer.length > 0;
  if (hasTodoGrid) {
    $todoContainer.find('ul.flex-list > li.flex-row:not(.flex-row-header)').each((_, rowEl) => {
      const { courseTitle: rawCourse, category, startDate, endDate, subject, content, action } = parseTodoRow(
        $,
        $(rowEl),
        pageUrl
      );

      if (isSurveyTodoRow(category, subject)) return;

      const courseTitle = rawCourse || 'CCS 課題・TODO';
      const title = subject || content.slice(0, 80);
      const key = `${action.url || ''}|${category}|${courseTitle}|${title}`;
      if (!title || seen.has(key)) return;
      seen.add(key);

      const dueDate = endDate || startDate;
      const dueLabel = endDate ? `${endDate.replace(/^20\d{2}\//, '')} まで` : category || '確認';
      const urgent =
        isUrgentDate(endDate) ||
        /本日|今日|明日|締切|緊急|未提出|提出/.test(`${subject} ${content} ${category}`);

      assignments.push({
        id: `live-assign-${assignments.length + 1}`,
        courseTitle: courseTitle.slice(0, 60),
        title: title.slice(0, 120),
        dueDate,
        dueLabel,
        urgent,
        completed: false,
        url: action.url,
        postback: action.postback,
      });
    });
  }

  const hasLeftCol = $('#ctl00_ContentMain_ctlLeftColumn').length > 0;
  const isNguTimetableOrPortal =
    hasTodoGrid ||
    hasLeftCol ||
    /JP02001\.aspx|TP01001\.aspx/i.test(pageUrl || '') ||
    $('[id^="ctl00_ContentMain_"]').length > 0;
  if (isNguTimetableOrPortal) {
    return assignments.slice(0, 30);
  }

  // Generic fallback for non-NGU HTML fixtures
  $('tr, li, dl').each((_, el) => {
    const $el = $(el);
    if ($el.hasClass('flex-row-header') || $el.find('table').length > 0) return;
    const text = cleanText($el.text());
    if (text.length < 8 || text.length > 280) return;
    if (!/課題|レポート|小テスト|提出|締切|期限/.test(text)) return;

    const dateMatch = text.match(/(20\d{2}[\/.-]\d{1,2}[\/.-]\d{1,2}(?:\s+\d{1,2}:\d{2})?|\d{1,2}[\/月]\d{1,2}日?(?:\s+\d{1,2}:\d{2})?)/);
    const anchor = $el.find('a, input[type="submit"], button').first();
    const action = extractActionFromElement($, anchor, pageUrl);
    if (!dateMatch && !action.url && !action.postback) return;

    const anchorText = cleanText(anchor.text() || anchor.attr('value'));
    const titleText =
      anchorText && anchorText.length >= 4
        ? anchorText
        : cleanText(text.replace(dateMatch?.[0] || '', ''));
    if (!titleText || titleText.length < 4 || seen.has(titleText)) return;
    seen.add(titleText);

    assignments.push({
      id: `live-assign-${assignments.length + 1}`,
      courseTitle: 'CCS 課題・提出物',
      title: titleText.slice(0, 120),
      dueDate: dateMatch ? dateMatch[1] : '',
      dueLabel: dateMatch ? dateMatch[1] : '期限確認',
      urgent: /本日|今日|明日|締切|緊急|未提出/.test(text),
      completed: false,
      url: action.url,
      postback: action.postback,
    });
  });

  return assignments.slice(0, 30);
}

export function applyAlertsToCourses(courses, alerts) {
  if (!Array.isArray(courses) || !Array.isArray(alerts) || courses.length === 0 || alerts.length === 0) {
    return;
  }
  const dayMap = { 月: 'mon', 火: 'tue', 水: 'wed', 木: 'thu', 金: 'fri', 土: 'sat', 日: 'sun' };
  const idOf = (url) => {
    const m = String(url || '').match(/[?&]jugyou_id=([^&#]+)/i);
    return m ? decodeURIComponent(m[1]) : '';
  };
  const typeLabel = { cancel: '休講', makeup: '補講', room: '教室変更' };
  const isGenericNote = (note) => !note || /^(補講|休講)情報あり$/.test(note);

  for (const alert of alerts) {
    const normalized = normalizeFullwidth(`${alert.course} ${alert.detail}`);
    const slotMatch = normalized.match(/\[([月火水木金土日])([1-6])\]/);
    const slotDay = slotMatch ? dayMap[slotMatch[1]] : null;
    const slotPeriod = slotMatch ? Number(slotMatch[2]) : null;
    const alertId = idOf(alert.url);

    const noteText =
      alert.date && slotMatch
        ? `${alert.date} ${slotMatch[1]}曜${slotMatch[2]}限 ${typeLabel[alert.type] || '授業変更'}`
        : alert.detail;

    // Prefer exact jugyou_id match; the slot in an alert may describe the makeup slot, not the course's normal slot.
    const idMatched = alertId
      ? courses.filter((c) => idOf(c.url) === alertId)
      : [];
    const targets =
      idMatched.length > 0
        ? idMatched
        : courses.filter((course) => {
            if (!course.title || course.title.length < 2) return false;
            const matchesTitle =
              alert.course.includes(course.title) ||
              alert.detail.includes(course.title) ||
              course.title.includes(alert.course);
            const matchesSlot = Boolean(
              slotDay && slotPeriod && course.day === slotDay && course.period === slotPeriod
            );
            return matchesTitle || matchesSlot;
          });

    for (const course of targets) {
      if (alert.type === 'cancel') {
        course.status = 'cancelled';
        course.statusNote = noteText;
      } else if (alert.type === 'room') {
        course.status = 'room_changed';
        course.statusNote = noteText;
      } else if (alert.type === 'makeup' && isGenericNote(course.statusNote)) {
        course.statusNote = noteText;
      }
    }
  }
}

function mergePortalPayloads(target, source, idPrefix) {
  const addedLinks = [];
  if (source.profile?.name && source.profile.name !== source.profile.loginId && target.profile.name === target.profile.loginId) {
    target.profile.name = source.profile.name;
  }

  const seenLinkKeys = new Set(
    target.menuLinks.map((l) => `${l.label}|${l.url || ''}|${l.postback?.eventTarget || ''}`)
  );
  for (const link of source.menuLinks || []) {
    const key = `${link.label}|${link.url || ''}|${link.postback?.eventTarget || ''}`;
    if (seenLinkKeys.has(key)) continue;
    seenLinkKeys.add(key);
    const remapped = { ...link, id: `${idPrefix}-${link.id}` };
    if (target.menuLinks.length < 100) {
      target.menuLinks.push(remapped);
      addedLinks.push(remapped);
    }
  }

  mergeTimetableDataIntoPortal(target, source);

  if (source.cleanDocument && target.cleanDocument) {
    const seenBlocks = new Set(target.cleanDocument.blocks.map((b) => b.text));
    for (const b of source.cleanDocument.blocks || []) {
      if (!seenBlocks.has(b.text) && target.cleanDocument.blocks.length < 80) {
        seenBlocks.add(b.text);
        target.cleanDocument.blocks.push(b);
      }
    }
    for (const t of source.cleanDocument.tables || []) {
      if (target.cleanDocument.tables.length < 16) {
        target.cleanDocument.tables.push(t);
      }
    }
    const seenActions = new Set(
      target.cleanDocument.actions.map((a) => `${a.label}|${a.url || ''}|${a.postback?.eventTarget || ''}`)
    );
    for (const a of source.cleanDocument.actions || []) {
      const key = `${a.label}|${a.url || ''}|${a.postback?.eventTarget || ''}`;
      if (!seenActions.has(key) && target.cleanDocument.actions.length < 60) {
        seenActions.add(key);
        target.cleanDocument.actions.push(a);
      }
    }
  }

  return addedLinks;
}

function mergeTimetableDataIntoPortal(target, source) {
  if (source.profile) {
    if (source.profile.year) target.profile.year = source.profile.year;
    if (typeof source.profile.gpa === 'number') target.profile.gpa = source.profile.gpa;
    if (typeof source.profile.earnedCredits === 'number') {
      target.profile.earnedCredits = source.profile.earnedCredits;
    }
    if (typeof source.profile.inProgressCredits === 'number') {
      target.profile.inProgressCredits = source.profile.inProgressCredits;
    }
    if (typeof source.profile.requiredCredits === 'number') {
      target.profile.requiredCredits = source.profile.requiredCredits;
    }
  }

  const seenCourses = new Set(target.courses.map((c) => `${c.day}|${c.period}|${c.title}`));
  for (const course of source.courses || []) {
    const key = `${course.day}|${course.period}|${course.title}`;
    if (seenCourses.has(key)) continue;
    seenCourses.add(key);
    target.courses.push(course);
  }

  const seenNotices = new Set(target.notices.map((n) => n.title));
  for (const notice of source.notices || []) {
    if (seenNotices.has(notice.title) || target.notices.length >= 40) continue;
    seenNotices.add(notice.title);
    target.notices.push({ ...notice, id: `live-notice-${target.notices.length + 1}` });
  }

  const seenAlerts = new Set(target.alerts.map((a) => `${a.course}|${a.detail}`));
  for (const alert of source.alerts || []) {
    const key = `${alert.course}|${alert.detail}`;
    if (seenAlerts.has(key) || target.alerts.length >= 8) continue;
    seenAlerts.add(key);
    target.alerts.push({ ...alert, id: `live-alert-${target.alerts.length + 1}` });
  }

  const seenAssignments = new Set(
    target.assignments.map((a) => `${a.url || ''}|${a.courseTitle}|${a.title}`)
  );
  for (const assign of source.assignments || []) {
    const key = `${assign.url || ''}|${assign.courseTitle}|${assign.title}`;
    if (seenAssignments.has(key) || target.assignments.length >= 30) continue;
    seenAssignments.add(key);
    target.assignments.push({ ...assign, id: `live-assign-${target.assignments.length + 1}` });
  }

  const seenSurveys = new Set(
    (target.surveys || []).map((s) => `${s.url || ''}|${s.courseTitle || ''}|${s.title}`)
  );
  if (!target.surveys) target.surveys = [];
  for (const survey of source.surveys || []) {
    const key = `${survey.url || ''}|${survey.courseTitle || ''}|${survey.title}`;
    if (seenSurveys.has(key) || target.surveys.length >= 30) continue;
    seenSurveys.add(key);
    target.surveys.push({ ...survey, id: `live-survey-${target.surveys.length + 1}` });
  }
}

function pickTimetableCandidates(menuLinks) {
  const scored = [];
  for (const link of menuLinks || []) {
    const label = link.label || '';
    const url = link.url || '';
    let score = 0;
    if (/JP02001\.aspx/i.test(url)) {
      score = 120;
    } else if (/My時間割|マイ時間割|個人時間割|時間割表|時間割/.test(label) && !/検索|シラバス検索|変更/.test(label)) {
      score = 100;
    } else if (/スケジュール|履修確認|履修状況/.test(label) || /timetable|jikanwari|schedule|rishu/i.test(url)) {
      score = 60;
    }
    if (score > 0) {
      scored.push({ link, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 2).map((s) => s.link);
}

function maskPersonalText(text, userId, userName) {
  let out = String(text || '');
  if (userId && userId.length >= 2) {
    out = out.split(userId).join('[USER_ID]');
  }
  if (userName && userName.length >= 2) {
    out = out.split(userName).join('[USER_NAME]');
  }
  return out;
}

function extractPageStructureSummary(role, pageUrl, html) {
  const $ = cheerio.load(html || '');
  const title = cleanText($('title').text()).slice(0, 80);

  const frames = [];
  $('frame[src], iframe[src]').each((_, el) => {
    if (frames.length >= 10) return;
    frames.push({
      tag: el.tagName?.toLowerCase() || 'frame',
      id: $(el).attr('id') || '',
      name: $(el).attr('name') || '',
      src: ($(el).attr('src') || '').slice(0, 180),
    });
  });

  const forms = [];
  $('form').each((_, el) => {
    if (forms.length >= 5) return;
    const $f = $(el);
    forms.push({
      id: $f.attr('id') || '',
      action: ($f.attr('action') || '').slice(0, 180),
      hiddenFieldCount: $f.find('input[type="hidden"]').length,
    });
  });

  const links = [];
  $('a, input[type="button"], input[type="submit"], button').each((_, el) => {
    if (links.length >= 40) return;
    const $el = $(el);
    const label = cleanText($el.text() || $el.attr('value') || $el.attr('title') || $el.find('img').attr('alt'));
    if (!label) return;
    const action = extractActionFromElement($, $el, pageUrl);
    if (!action.url && !action.postback) return;
    links.push({
      label: label.slice(0, 48),
      url: action.url ? action.url.slice(0, 160) : null,
      hasPostback: Boolean(action.postback),
      postbackTarget: action.postback ? action.postback.eventTarget.slice(0, 60) : null,
    });
  });

  const tables = [];
  $('table').each((_, tbl) => {
    if (tables.length >= 15) return;
    const $tbl = $(tbl);
    if ($tbl.find('table').length > 0) return;
    const grid = buildTableGrid($, $tbl, pageUrl);
    if (grid.length === 0) return;
    const colCount = grid.reduce((max, r) => Math.max(max, r.length), 0);
    const sampleRows = grid.slice(0, 4).map((r) => r.slice(0, 8).map((c) => (c?.text || '').slice(0, 32)));
    tables.push({
      id: $tbl.attr('id') || '',
      className: ($tbl.attr('class') || '').slice(0, 60),
      rowCount: grid.length,
      colCount,
      sampleRows,
    });
  });

  return {
    role,
    url: pageUrl,
    title,
    htmlLength: (html || '').length,
    frames,
    forms,
    links,
    tables,
  };
}

function extractAcademicProfileFromHtml($) {
  const out = {};
  const yearText = cleanText($('#ctl00_ContentMain_ctlLabelThisYear').text());
  const springSelected = $('#ctl00_ContentMain_ctlBtnSpring').hasClass('selected');
  const autumnSelected = $('#ctl00_ContentMain_ctlBtnAutumn').hasClass('selected');
  const term = springSelected ? '春学期' : autumnSelected ? '秋学期' : '';
  if (yearText) {
    out.year = term ? `${yearText} / ${term}` : yearText;
  }

  const $tani = $('#ctl00_ContentMain_ctlGridTani');
  if ($tani.length) {
    $tani.find('tr').each((_, tr) => {
      const cells = $(tr)
        .find('th, td')
        .map((__, c) => cleanText($(c).text()))
        .get();
      if (cells.length === 0) return;
      if (cells[0] === '合計' && cells.length >= 5) {
        const taking = Number.parseFloat(normalizeFullwidth(cells[2]));
        const earned = Number.parseFloat(normalizeFullwidth(cells[3]));
        const lacking = Number.parseFloat(normalizeFullwidth(cells[4]));
        if (Number.isFinite(taking)) {
          out.inProgressCredits = taking;
        }
        if (Number.isFinite(earned)) {
          out.earnedCredits = earned;
          const totalReq =
            (Number.isFinite(taking) ? taking : 0) + earned + (Number.isFinite(lacking) ? lacking : 0);
          out.requiredCredits = totalReq > 0 ? totalReq : 124;
        }
      } else if (cells[0].toUpperCase() === 'GPA' && cells.length >= 2) {
        const gpaVal = Number.parseFloat(normalizeFullwidth(cells[1]));
        if (Number.isFinite(gpaVal)) {
          out.gpa = gpaVal;
        }
      }
    });
  }
  return out;
}

function extractNguTopAlerts($, pageUrl) {
  const alerts = [];
  const $banner = $('#ctl00_ContentMain_ctlMBanner');
  if (!$banner.length) return null;

  $banner.find('li.top-list__item').each((_, el) => {
    const $li = $(el);
    const $a = $li.find('a').first();
    const action = extractActionFromElement($, $a, pageUrl);
    const date = cleanText($li.find('.top-class__date').text()) || '新着';
    const $titleClone = $li.find('.top-class__title').first().clone();
    const badge = cleanText($titleClone.find('.top-list__notice').text());
    $titleClone.find('.top-list__notice').remove();
    const course = cleanText($titleClone.text()) || cleanText($li.text());
    if (!course) return;

    const type = /休講/.test(badge) ? 'cancel' : /補講/.test(badge) ? 'makeup' : 'room';
    alerts.push({
      id: `live-alert-${alerts.length + 1}`,
      type,
      course,
      detail: `${date} ${course}${badge ? `（${badge}）` : ''}`,
      date,
      url: action.url,
      postback: action.postback,
    });
  });

  return alerts.slice(0, 8);
}

function extractNguLeftColumnNotices($, pageUrl) {
  const $left = $('#ctl00_ContentMain_ctlLeftColumn');
  if (!$left.length) return null;

  const notices = [];
  const seen = new Set();

  // BBS notices only (section.top-bbs / TP11011.aspx).
  // Contact box items (section.top-contact / TP10011.aspx) are already served in the dedicated Messages tab.
  // When CCS2 splits BBS into tabs (.latest, .important, .student, .ranking), only take official university tabs
  // (.latest + .important) so student bulletin posts and stale ranking items don't pollute Notices.
  const $officialBbsItems = $left.find(
    'section.top-bbs .latest ul.top-list li.top-list__item, section.top-bbs .important ul.top-list li.top-list__item'
  );
  const $bbsItems =
    $officialBbsItems.length > 0
      ? $officialBbsItems
      : $left.find('section.top-bbs ul.top-list li.top-list__item');

  $bbsItems.each((_, el) => {
    const $li = $(el);
    const $a = $li.find('a').first();
    const action = extractActionFromElement($, $a, pageUrl);
    const $titleClone = $li.find('.top-bbs__title').first().clone();
    const badgeText = cleanText($titleClone.find('.top-list__notice').text());
    $titleClone.find('.top-list__notice').remove();
    const titleText = cleanText($titleClone.text());
    if (!titleText) return;

    const meta = cleanText($li.find('.top-bbs__date').text());
    const dateMatch = meta.match(/^(\d{4}[\/.-]\d{1,2}[\/.-]\d{1,2}|\d{1,2}\/\d{1,2})/);
    const date = dateMatch ? dateMatch[1] : '新着';
    const sender = cleanText(meta.replace(dateMatch?.[0] || '', '')) || '掲示板';
    const key = `${titleText}|${action.url || ''}`;
    if (seen.has(key)) return;
    seen.add(key);

    const isImportant = /重要|必読/.test(`${badgeText} ${titleText}`);
    notices.push({
      id: `live-notice-${notices.length + 1}`,
      title: titleText.slice(0, 120),
      summary: `${sender} · ${date} — ${titleText}`.slice(0, 220),
      date,
      category: isImportant ? 'important' : classifyNoticeCategory(`${titleText} ${sender}`),
      sender,
      unread: /未読/.test(badgeText),
      url: action.url,
      postback: action.postback,
    });
  });

  return notices.slice(0, 40);
}

function extractNguSidebarMenuLinks($, pageUrl) {
  const $list = $('#ctl00_ctlSideBar ul.sidebarmainmenu-list, .sidebarmainmenu-list').first();
  if (!$list.length) return null;

  const menuLinks = [];
  const seenLinkKeys = new Set();

  const addLink = ($a, section) => {
    const label = cleanText($a.text() || $a.attr('title') || $a.find('img').attr('alt'));
    if (!label || label.length > 80) return;
    if (/^(?:ホーム|ログアウト)$/.test(label)) return;

    const action = extractActionFromElement($, $a, pageUrl);
    if (action.blockedExternal || (!action.url && !action.postback)) return;

    const key = `${label}|${action.url || ''}|${action.postback?.eventTarget || ''}`;
    if (seenLinkKeys.has(key)) return;
    seenLinkKeys.add(key);

    menuLinks.push({
      id: `link-${menuLinks.length + 1}`,
      label,
      url: action.url,
      postback: action.postback,
      section,
    });
  };

  $list.children('li.sidebarmainmenu-list__item').each((_, li) => {
    const $li = $(li);
    const $subLinks = $li.find('ul.sidebarmainmenu-list__sub a');
    if ($subLinks.length > 0) {
      const $clone = $li.clone();
      $clone.find('ul').remove();
      const heading = cleanText($clone.text()) || 'ポータルメニュー';
      $subLinks.each((__, a) => addLink($(a), heading));
    } else {
      $li.children('a').each((__, a) => addLink($(a), 'ポータルメニュー'));
    }
  });

  $('nav.headertopbar a').each((_, a) => {
    const $a = $(a);
    const label = cleanText($a.text());
    if (/^(?:ホーム|ログアウト|お知らせ)$/.test(label)) return;
    addLink($a, 'ポータルメニュー');
  });

  return menuLinks;
}

export function parsePortalPage(html, pageUrl, loginId = '') {
  const $ = cheerio.load(html);
  const title = cleanText($('title').text()) || 'CCS ポータル';

  // Detect user name if displayed in header/welcome block
  let userName = '';
  const bodyTextSample = cleanText(
    $('header#ctl00_ctlHeader, header, .head_area, #header, [id*="Header"], [id*="User"], [id*="Name"]').text()
  );
  const greetMatch = bodyTextSample.match(
    /(?:おはようございます|こんにちは|こんばんは)[、,\s]*([^\s　]{1,12}(?:[\s　]+[^\s　]{1,10})?)\s*(?:さん|様)/
  );
  if (greetMatch) {
    userName = greetMatch[1].trim();
  } else {
    const nameMatch = bodyTextSample.match(/([^\s　]{2,12}(?:[\s　]+[^\s　]{1,10})?)\s*(?:さん|様)/);
    if (nameMatch) {
      userName = nameMatch[1].replace(/^(?:おはようございます|こんにちは|こんばんは)[、,\s]*/, '').trim();
    }
  }

  // Extract navigation links: strictly from NGU sidebar/header when present
  let menuLinks = extractNguSidebarMenuLinks($, pageUrl);
  if (menuLinks === null) {
    menuLinks = [];
    const seenLinkKeys = new Set();

    $('a, input[type="button"], input[type="submit"], button').each((_, el) => {
      const $el = $(el);
      const label = cleanText($el.text() || $el.attr('value') || $el.attr('title') || $el.find('img').attr('alt'));
      if (!label || label.length > 80) return;

      const action = extractActionFromElement($, $el, pageUrl);
      if (action.blockedExternal || (!action.url && !action.postback)) return;

      const key = `${label}|${action.url || ''}|${action.postback?.eventTarget || ''}`;
      if (seenLinkKeys.has(key)) return;
      seenLinkKeys.add(key);

      menuLinks.push({
        id: `link-${menuLinks.length + 1}`,
        label,
        url: action.url,
        postback: action.postback,
        section: detectMenuSection(label),
      });
    });
  }

  // Extract notices: prefer NGU Top left-column structure; skip generic heuristic on NGU timetable/TODO pages
  let notices = extractNguLeftColumnNotices($, pageUrl);
  const isNguTimetablePage = $('#ctl00_ContentMain_ctlGridJikan, #ctl00_ContentMain_ctlTabelTodo').length > 0;
  if (!notices && isNguTimetablePage) {
    notices = [];
  }
  if (!notices) {
    notices = [];
    const seenNotices = new Set();

    $('tr, li, dl').each((_, el) => {
      const $el = $(el);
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

      const action = extractActionFromElement($, anchor, pageUrl);

      notices.push({
        id: `live-notice-${notices.length + 1}`,
        title: titleText.slice(0, 120),
        summary: text.slice(0, 220),
        date: dateMatch ? dateMatch[1] : '新着',
        category: classifyNoticeCategory(text),
        sender: 'CCS ポータル',
        unread: /未読|NEW|新着/i.test(text),
        url: action.url,
        postback: action.postback,
      });
    });
  }

  // Extract class alerts: prefer NGU Top banner, fall back to notice classification
  let alerts = extractNguTopAlerts($, pageUrl);
  if (!alerts) {
    alerts = notices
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
  }

  const academicProfile = extractAcademicProfileFromHtml($);
  const courses = extractCoursesFromHtml(html, pageUrl);
  const assignments = extractAssignmentsFromHtml(html, pageUrl);
  const surveys = extractSurveysFromHtml(html, pageUrl);
  applyAlertsToCourses(courses, alerts);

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
      campus: '',
      department: '',
      ...academicProfile,
    },
    courses,
    assignments,
    surveys,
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
    cleanText($('h1, h2, .page-title, .title, title').first().text()) || 'CCS ページ';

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
          const a = $cell.find('a, input[type="button"], input[type="submit"], button').first();
          const action = extractActionFromElement($, a, pageUrl);
          const $lis = $cell.find('li');
          const cellText =
            $lis.length > 1
              ? $lis
                  .map((__, li) => cleanText($(li).text()))
                  .get()
                  .filter(Boolean)
                  .join('\n')
              : cleanText($cell.text());
          cells.push({
            text: cellText,
            isHeader: cell.tagName?.toLowerCase() === 'th',
            url: action.url,
            postback: action.postback,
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

  // Extract actionable links on this page (scope to #ctl00_ContentMain when present to avoid global nav clutter)
  const actions = [];
  const seen = new Set();
  const $actionScope = $('#ctl00_ContentMain').length > 0 ? $('#ctl00_ContentMain') : $.root();
  $actionScope.find('a, input[type="button"], input[type="submit"], button').each((_, el) => {
    const $el = $(el);
    if ($el.closest('header, nav, footer, .header, .gnav, .side-menu, #side_menu').length > 0) return;
    const label = cleanText($el.text() || $el.attr('value') || $el.attr('title'));
    if (!label || label.length > 80) return;
    const action = extractActionFromElement($, $el, pageUrl);
    if (action.blockedExternal || (!action.url && !action.postback)) return;
    const key = `${label}|${action.url || ''}|${action.postback?.eventTarget || ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    actions.push({ label, url: action.url, postback: action.postback });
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

function extractHtmlWithNewlines($, $el) {
  if (!$el || !$el.length) return '';
  const $clone = $el.clone();
  $clone.find('script, style').remove();
  $clone.find('br').replaceWith('\n');
  $clone.find('p, div, li, tr').each((_, node) => {
    $(node).append('\n');
  });
  return $clone
    .text()
    .replace(/\u00a0/g, ' ')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitMessageSubjectAndCourse(rawSubject) {
  const text = cleanText(rawSubject);
  const slotMatch = text.match(/^(.+?)\s+-\s+(\[[月火水木金土日][1-6１-６]\].+)$/);
  if (slotMatch) {
    return { subject: cleanText(slotMatch[1]), courseName: cleanText(slotMatch[2]) };
  }
  const bracketMatch = text.match(/^(.+?)\s+-\s+(\[[^\]]+\].+)$/);
  if (bracketMatch) {
    return { subject: cleanText(bracketMatch[1]), courseName: cleanText(bracketMatch[2]) };
  }
  return { subject: text, courseName: '' };
}

function sanitizeExternalOrCcsHref(href, baseUrl) {
  if (!href || typeof href !== 'string') return null;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#') || /^(?:javascript|data|vbscript|mailto|tel):/i.test(trimmed)) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    if (resolved.protocol === 'http:' && resolved.hostname === 'ccs2.ngu.ac.jp') {
      resolved.protocol = 'https:';
    }
    return {
      url: resolved.toString(),
      isExternal: resolved.origin !== CCS_ORIGIN,
    };
  } catch {
    return null;
  }
}

export function parseMessagesListPage(html, pageUrl, folder = 'all', page = 1) {
  const $ = cheerio.load(html || '');
  const counts = { all: 0, jugyou: 0, hitudoku: 0, soudan: 0, reply: 0 };

  $('#ctl00_ContentMain_ctlSideBar_ctlMenu_ctlMenu a').each((_, el) => {
    const $a = $(el);
    const label = cleanText($a.text());
    const href = ($a.attr('href') || '').trim();
    const countMatch = label.match(/\((\d+)\)/);
    const count = countMatch ? Number.parseInt(countMatch[1], 10) : 0;

    if (/^全て/.test(label) || /TP10001\.aspx$/i.test(href)) {
      counts.all = count;
    } else if (/^授業連絡/.test(label) || /jugyou=1/i.test(href)) {
      counts.jugyou = count;
    } else if (/^必読情報/.test(label) || /hitudoku=1/i.test(href)) {
      counts.hitudoku = count;
    } else if (/^問合せ相談/.test(label) || /TP10002\.aspx/i.test(href)) {
      counts.soudan = count;
    } else if (/^質問・返信/.test(label) || /TP10003\.aspx/i.test(href)) {
      counts.reply = count;
    }
  });

  const messages = [];
  $('#ctl00_ContentMain_ctlDetail_ctlList ul.flex-list > li.flex-row:not(.flex-row-header)').each((idx, rowEl) => {
    const $row = $(rowEl);
    const isInquiry = folder === 'soudan' || $row.find('.flex-item.soudan_bunrui_name').length > 0;

    if (isInquiry) {
      const date = cleanText($row.find('.flex-item.disp_datetime .flex-cell-value').text());
      const courseName = cleanText($row.find('.flex-item.soudan_bunrui_name .flex-cell-value').text());
      const rawSubject = cleanText($row.find('.flex-item.kenmei .flex-cell-value').text());
      const href = $row.find('.flex-item.kenmei .flex-cell-value a').first().attr('href');
      let url = null;
      if (href) {
        try {
          url = resolveAllowedCcsUrl(href, pageUrl);
        } catch {
          url = null;
        }
      }
      const statusText = cleanText($row.find('.flex-item.status .flex-cell-value').text());
      const unread = /未読/.test(statusText);
      const closed = $row.hasClass('closed') || /終了/.test(statusText);
      if (!rawSubject && !url) return;

      let soudanSeq = '';
      if (url) {
        try {
          soudanSeq = new URL(url).searchParams.get('soudan_seq') || '';
        } catch {
          soudanSeq = '';
        }
      }

      messages.push({
        id: soudanSeq ? `msg-soudan-${soudanSeq}` : `msg-soudan-${page}-${idx + 1}`,
        kind: 'inquiry',
        category: '問合せ相談',
        date,
        sender: courseName || '問合せ相談',
        courseName,
        subject: rawSubject || '(件名なし)',
        statusText,
        unread,
        closed,
        deadline: '',
        url,
      });
      return;
    }

    const category = cleanText($row.find('.flex-item.msg_kb_name .flex-cell-value').text()) || '連絡';
    const date = cleanText($row.find('.flex-item.disp_datetime .flex-cell-value').text());
    const sender = cleanText($row.find('.flex-item.from_name .flex-cell-value').text()) || 'CCS';
    const rawSubject = cleanText($row.find('.flex-item.kenmei .flex-cell-value').text());
    const { subject, courseName } = splitMessageSubjectAndCourse(rawSubject);
    const href = $row.find('.flex-item.kenmei .flex-cell-value a').first().attr('href');
    let url = null;
    if (href) {
      try {
        url = resolveAllowedCcsUrl(href, pageUrl);
      } catch {
        url = null;
      }
    }
    const statusText = cleanText($row.find('.flex-item.status .flex-cell-value').text());
    const unread = /未読/.test(statusText);
    const deadline = cleanText($row.find('.flex-item.kigen_date .flex-cell-value').text());

    if (!subject && !url) return;

    let renSeq = '';
    if (url) {
      try {
        renSeq = new URL(url).searchParams.get('ren_seq') || '';
      } catch {
        renSeq = '';
      }
    }

    messages.push({
      id: renSeq ? `msg-${renSeq}` : `msg-${folder}-${page}-${idx + 1}`,
      kind: 'message',
      category,
      date,
      sender,
      courseName,
      subject: subject || rawSubject || '(件名なし)',
      statusText,
      unread,
      closed: false,
      deadline,
      url,
    });
  });

  let maxPage = page;
  $('a[href*="page="]').each((_, el) => {
    const href = ($(el).attr('href') || '').trim();
    if (!/TP1000[123]\.aspx/i.test(href)) return;
    const m = href.match(/[?&]page=(\d+)/i);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxPage) {
        maxPage = n;
      }
    }
  });

  let composeUrl = CCS_NEW_INQUIRY_URL;
  const createHref = $('#ctl00_ContentMain_ctlDetail_ctlCreate').attr('href');
  if (createHref) {
    try {
      composeUrl = resolveAllowedCcsUrl(createHref, pageUrl);
    } catch {
      composeUrl = CCS_NEW_INQUIRY_URL;
    }
  }

  return {
    folder,
    page,
    totalPages: maxPage,
    hasPrev: page > 1,
    hasNext: page < maxPage,
    counts,
    messages,
    composeUrl,
    pageUrl,
  };
}

export function parseMessageDetailPage(html, pageUrl) {
  const $ = cheerio.load(html || '');

  // Branch A: TP10011.aspx standard CCS message detail
  const hasRenraku =
    $('#ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlKenmei').length > 0 ||
    $('#ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlNaiyou').length > 0;

  if (hasRenraku) {
    const renSeq = cleanText($('#ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlRenSeq').text());
    const sentAt = cleanText($('#ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlEntryDatetime').text());
    const sender = cleanText($('#ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlUserSimei').text());
    const courseName = cleanText($('#ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlRelationName').text());
    const subject = cleanText($('#ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlKenmei').text());
    const deadline = cleanText($('#ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlKigenDate').text());
    const body = extractHtmlWithNewlines($, $('#ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlNaiyou'));

    const links = [];
    const seenLinks = new Set();
    $('#ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlFuzokuLinks a').each((_, el) => {
      const parsed = sanitizeExternalOrCcsHref($(el).attr('href'), pageUrl);
      if (!parsed || seenLinks.has(parsed.url)) return;
      seenLinks.add(parsed.url);
      const label = cleanText($(el).text()) || parsed.url;
      links.push({ label, url: parsed.url, isExternal: parsed.isExternal });
    });

    const attachments = [];
    const seenFiles = new Set();
    $('#ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlFuzokuFiles a').each((_, el) => {
      const href = $(el).attr('href');
      if (!href) return;
      try {
        const resolved = resolveAllowedCcsUrl(href, pageUrl);
        if (seenFiles.has(resolved)) return;
        seenFiles.add(resolved);
        attachments.push({
          name: cleanText($(el).text()) || '添付ファイル',
          url: resolved,
        });
      } catch {
        // Ignore disallowed attachment URL
      }
    });

    let replyUrl = null;
    const replyHref = $('#ctl00_ContentMain_ctlDetail_ctlReplyLink').attr('href');
    if (replyHref) {
      try {
        replyUrl = resolveAllowedCcsUrl(replyHref, pageUrl);
      } catch {
        replyUrl = null;
      }
    }

    const replies = [];
    const $replyInfo = $('#ctl00_ContentMain_ctlDetail_ctlReplyInfo');
    if ($replyInfo.length > 0) {
      const $replyClone = $replyInfo.clone();
      $replyClone.find('#ctl00_ContentMain_ctlDetail_ctlReply, #ctl00_ContentMain_ctlDetail_ctlReplyLink, script, style').remove();
      $replyClone.find('ul.flex-list > li.flex-row:not(.flex-row-header), tr, .reply_item, dl').each((_, el) => {
        const $item = $(el);
        if ($item.find('tr').length > 0) return;
        const itemText = extractHtmlWithNewlines($, $item);
        if (!itemText || /登録されている返信情報はありません/.test(itemText)) return;
        const author = cleanText($item.find('[id*="User"], [id*="Simei"], .from_name .flex-cell-value').first().text());
        const date = cleanText($item.find('[id*="Datetime"], [id*="Date"], .disp_datetime .flex-cell-value').first().text());
        replies.push({ author: author || undefined, date: date || undefined, body: itemText });
      });

      if (replies.length === 0) {
        const fallbackReplyText = extractHtmlWithNewlines($, $replyClone);
        if (
          fallbackReplyText &&
          !/^登録されている返信情報はありません[。.]?$/.test(fallbackReplyText) &&
          fallbackReplyText.length > 4
        ) {
          const cleaned = fallbackReplyText.replace(/登録されている返信情報はありません[。.]?/g, '').trim();
          if (cleaned) {
            replies.push({ body: cleaned });
          }
        }
      }
    }

    return {
      kind: 'message',
      renSeq,
      subject: subject || '(件名なし)',
      sender: sender || 'CCS',
      courseName,
      sentAt,
      deadline,
      status: '',
      body,
      links,
      attachments,
      replies,
      replyUrl,
      sourceUrl: pageUrl,
    };
  }

  // Branch B: TP10121.aspx inquiry consultation detail
  const hasInquiryHead = $('#ctl00_ContentMain_ctlDetail_ctlHead_ctlKenmei').length > 0;
  if (hasInquiryHead) {
    const courseName = cleanText($('#ctl00_ContentMain_ctlDetail_ctlHead_ctlBunrui').text());
    const sender = cleanText($('#ctl00_ContentMain_ctlDetail_ctlHead_ctlUserSimei').text()) || '問合せ相談';
    const subject = cleanText($('#ctl00_ContentMain_ctlDetail_ctlHead_ctlKenmei').text()) || '(件名なし)';
    const status = cleanText($('#ctl00_ContentMain_ctlDetail_ctlHead_ctlStatus').text());

    let replyUrl = null;
    const reqHref = $('#ctl00_ContentMain_ctlDetail_ctlRequestion').attr('href');
    if (reqHref) {
      try {
        replyUrl = resolveAllowedCcsUrl(reqHref, pageUrl);
      } catch {
        replyUrl = null;
      }
    }

    const attachments = [];
    const links = [];
    const seenAttachments = new Set();
    const seenLinks = new Set();

    const $detailClone = $('#ctl00_ContentMain_ctlDetail').clone();
    $detailClone
      .find(
        '#ctl00_ContentMain_ctlDetail_ctlHead, #ctl00_ContentMain_ctlDetail_ctlLinkArea, #ctl00_ContentMain_ctlDetail_ctlFooterPrevious, #ctl00_ContentMain_ctlDetail_ctlRequestion, script, style'
      )
      .remove();

    $detailClone.find('a').each((_, el) => {
      const href = $(el).attr('href');
      const parsed = sanitizeExternalOrCcsHref(href, pageUrl);
      if (!parsed) return;
      const label = cleanText($(el).text()) || parsed.url;
      if (/Storage\/|[?&]download=1/i.test(parsed.url)) {
        if (!seenAttachments.has(parsed.url)) {
          seenAttachments.add(parsed.url);
          attachments.push({ name: label, url: parsed.url });
        }
      } else if (!seenLinks.has(parsed.url)) {
        seenLinks.add(parsed.url);
        links.push({ label, url: parsed.url, isExternal: parsed.isExternal });
      }
    });

    const body = extractHtmlWithNewlines($, $detailClone);

    return {
      kind: 'inquiry',
      renSeq: '',
      subject,
      sender,
      courseName,
      sentAt: '',
      deadline: '',
      status,
      body: body || '本文は公式CCSから確認できます。',
      links,
      attachments,
      replies: [],
      replyUrl,
      sourceUrl: pageUrl,
    };
  }

  // Branch C: Generic fallback
  const doc = extractCleanDocument(html, pageUrl);
  return {
    kind: 'message',
    renSeq: '',
    subject: doc.title || 'CCSメッセージ',
    sender: 'CCS',
    courseName: '',
    sentAt: '',
    deadline: '',
    status: '',
    body: doc.blocks.map((b) => b.text).join('\n\n') || 'メッセージ本文が見つかりませんでした。',
    links: doc.actions
      .filter((a) => a.url)
      .slice(0, 10)
      .map((a) => ({ label: a.label, url: a.url, isExternal: false })),
    attachments: [],
    replies: [],
    replyUrl: null,
    sourceUrl: pageUrl,
  };
}

function tryResolveCcsHref(href, pageUrl) {
  if (!href || typeof href !== 'string') return null;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#') || /^javascript:/i.test(trimmed)) return null;
  try {
    return resolveAllowedCcsUrl(trimmed, pageUrl);
  } catch {
    return null;
  }
}

function parseTaskFlexList($, $panel, kind, kindLabel, pageUrl) {
  const items = [];
  if (!$panel || !$panel.length) return items;

  $panel.find('ul.flex-list > li.flex-row:not(.flex-row-header)').each((idx, rowEl) => {
    const $row = $(rowEl);
    const title = cleanText($row.find('.flex-item.title .flex-cell-value').text());
    if (!title) return;

    const startAt = cleanText(
      $row.find('.flex-item.st_datetime .flex-cell-value, .flex-item.st_date .flex-cell-value').text()
    );
    const deadline = cleanText(
      $row.find('.flex-item.ed_datetime .flex-cell-value, .flex-item.ed_date .flex-cell-value').text()
    );
    const openStatus = cleanText(
      $row.find('.flex-item.states .flex-cell-value, .flex-item.open_status_name .flex-cell-value').text()
    );
    const isOpen = /受付中|実施中|公開中/.test(openStatus);

    const $submittedEl = $row
      .find('.flex-item.gaans .flex-cell-value, .flex-item.answer_status .flex-cell-value')
      .first();
    const submittedStatus = cleanText($submittedEl.text());
    const isUnsubmitted = /^未/.test(submittedStatus) || $row.find('.nonreport').length > 0;
    const feedback = cleanText($row.find('.flex-item.feedback .flex-cell-value').text());

    const timeLimit = cleanText($row.find('.flex-item.time_limit .flex-cell-value').text());
    const qCount = cleanText($row.find('.flex-item.setumon_cnt .flex-cell-value').text());
    const meta = [timeLimit, qCount].filter(Boolean).join(' · ');

    const $actionLink = $row
      .find('.flex-item.teisyutulink .flex-cell-value a, .flex-item.detail_link .flex-cell-value a')
      .first();
    const actionLabel = cleanText($actionLink.text());
    const url = tryResolveCcsHref($actionLink.attr('href'), pageUrl);

    items.push({
      id: `task-${kind}-${idx + 1}`,
      kind,
      kindLabel,
      title,
      startAt,
      deadline,
      openStatus,
      isOpen,
      submittedStatus,
      isUnsubmitted,
      feedback,
      meta,
      actionLabel,
      url,
    });
  });

  return items;
}

function parseMaterialTable($, $container, source, pageUrl) {
  const items = [];
  if (!$container || !$container.length) return items;

  $container.find('table.TextDownloadTable tr').each((idx, tr) => {
    const $tr = $(tr);
    const $fn = $tr.find('td.filename').first();
    if (!$fn.length) return;

    const $a = $fn.find('a').first();
    const parsedHref = sanitizeExternalOrCcsHref($a.attr('href'), pageUrl);
    const title = cleanText($a.text()) || cleanText($fn.text().replace(/[┣┗]/g, ''));
    if (!title && !parsedHref) return;

    const $clone = $fn.clone();
    $clone.find('a, span.mark').remove();
    const rawExtra = cleanText($clone.text());
    const fileName = rawExtra.replace(/^[（(]/, '').replace(/[）)]$/, '').trim();

    const hasLinkIcon = $a.find('img[src*="link-icon"]').length > 0;
    const isExternal = parsedHref ? parsedHref.isExternal : false;
    const isDownload = Boolean(
      parsedHref && !isExternal && !hasLinkIcon && /Storage\/|[?&]download=1/i.test(parsedHref.url)
    );

    const description = extractHtmlWithNewlines($, $tr.find('td.TextDownloadExplanation'));
    const meta = cleanText(
      $tr.find('td.TextDownloadOpenDate, td.TextDownloadUser').first().text()
    );

    items.push({
      id: `mat-${source}-${idx + 1}`,
      source,
      title: title || fileName || '教材',
      fileName,
      description,
      meta,
      url: parsedHref ? parsedHref.url : null,
      isExternal,
      isDownload,
    });
  });

  return items;
}

export function parseCourseDetailPage(html, pageUrl) {
  const $ = cheerio.load(html || '');

  const headerTitle = cleanText($('#ctl00_ContentMain_ctlJugyouTitle').text());
  const rawCode = normalizeFullwidth(cleanText($('#ctl00_ContentMain_ctlKamokuNo').text()));
  const codeMatch = rawCode.match(/[【\[]([A-Za-z0-9_-]+)[】\]]/);
  const courseCode = codeMatch ? codeMatch[1] : rawCode.replace(/^科目ナンバー[:：\s]*/, '');

  let year = '';
  let term = '';
  let room = '';
  $('#ctl00_ContentMain_ctlTblJugyoInfos tr').each((_, tr) => {
    const cells = $(tr)
      .find('th, td')
      .map((__, c) => cleanText($(c).text()))
      .get();
    for (let i = 0; i + 1 < cells.length; i += 2) {
      const k = cells[i];
      const v = normalizeFullwidth(cells[i + 1]);
      if (k === '年度') year = v;
      else if (k === '学期') term = v;
      else if (k === '教室') room = v;
    }
  });

  const syllabusUrl = tryResolveCcsHref($('#ctl00_ContentMain_ctlLinkSlbsConfirm').attr('href'), pageUrl);
  const renrakuUrl = tryResolveCcsHref($('#ctl00_ContentMain_ctlLinkRenraku').attr('href'), pageUrl);

  const sectionLinks = {
    report: tryResolveCcsHref($('#ctl00_ContentMain_ctlLinkReport').attr('href'), pageUrl),
    enquete: tryResolveCcsHref($('#ctl00_ContentMain_ctlLinkEnquete').attr('href'), pageUrl),
    rikaido: tryResolveCcsHref($('#ctl00_ContentMain_ctlLinkJugyouRikaido').attr('href'), pageUrl),
    test: tryResolveCcsHref($('#ctl00_ContentMain_ctlLinkTest').attr('href'), pageUrl),
    clicker: tryResolveCcsHref($('#ctl00_ContentMain_ctlLinkClicker').attr('href'), pageUrl),
    freeFolder: tryResolveCcsHref($('#ctl00_ContentMain_ctlLinkFreeFolder').attr('href'), pageUrl),
  };

  // Attendance history
  const attendance = [];
  $('#ctl00_ContentMain_ctlGridSyussekiCard tr').each((_, tr) => {
    const $tr = $(tr);
    if ($tr.find('th').length > 0) return;
    const date = cleanText($tr.find('td.syussekidate').text());
    const tds = $tr.find('td');
    if (!date || tds.length < 2) return;
    const mark = cleanText($(tds[1]).text()) || '-';
    let status = 'unrecorded';
    if (mark.includes('○') || mark.includes('〇')) status = 'present';
    else if (mark.includes('▲') || mark.includes('△')) status = 'late';
    else if (mark.includes('×')) status = 'absent';
    attendance.push({ date, mark, status });
  });

  // Tasks from all 5 activity panels
  const tasks = [
    ...parseTaskFlexList($, $('#ctl00_ContentMain_ctlPanelReport'), 'report', 'レポート', pageUrl),
    ...parseTaskFlexList($, $('#ctl00_ContentMain_ctlPanelEnquete'), 'minutepaper', 'MinutePaper', pageUrl),
    ...parseTaskFlexList($, $('#ctl00_ContentMain_ctlPanelJugyouRikaido'), 'rikaido', '理解度調査', pageUrl),
    ...parseTaskFlexList($, $('#ctl00_ContentMain_ctlPanelTest'), 'test', '小テスト', pageUrl),
    ...parseTaskFlexList($, $('#ctl00_ContentMain_ctlPanelClicker'), 'clicker', 'Clicker', pageUrl),
  ];

  // Materials from 教材BOX & フリーフォルダ
  const materials = [
    ...parseMaterialTable($, $('#ctl00_ContentMain_CtlPanelTextDownloadContents'), 'text_box', pageUrl),
    ...parseMaterialTable($, $('#ctl00_ContentMain_CtlPanelFreeFolderContents'), 'free_folder', pageUrl),
  ];

  // Class messages inside course
  const classMessages = [];
  $('#ctl00_ContentMain_ctlPanelRenraku ul.flex-list > li.flex-row:not(.flex-row-header)').each((idx, rowEl) => {
    const $row = $(rowEl);
    const title = cleanText($row.find('.flex-item.kenmei .flex-cell-value, .flex-item.title .flex-cell-value').text());
    const date = cleanText($row.find('.flex-item.disp_datetime .flex-cell-value, .flex-item.date .flex-cell-value').text());
    const url = tryResolveCcsHref($row.find('.flex-cell-value a').first().attr('href'), pageUrl);
    if (title) {
      classMessages.push({ id: `cmsg-${idx + 1}`, date, title, url });
    }
  });

  // Self-study links
  const selfStudyLinks = [];
  $('#ctl00_ContentMain_ctlGridJigakuJisyu tr').each((_, tr) => {
    const $tr = $(tr);
    if ($tr.find('th').length > 0) return;
    const cells = $tr
      .find('td')
      .map((__, td) => cleanText($(td).text()))
      .get()
      .filter(Boolean);
    if (cells.length === 0) return;
    const url = tryResolveCcsHref($tr.find('a').first().attr('href'), pageUrl);
    selfStudyLinks.push({
      label: cells[0],
      code: cells[1] || '',
      url,
    });
  });

  // Lecture themes (CCS2 splits 1-8 and 9-16 across two <ol>s inside #ctl00_ContentMain_ctlPanelThemeList)
  const themes = [];
  const $panelThemeItems = $('#ctl00_ContentMain_ctlPanelThemeList ol > li');
  const $themeItems =
    $panelThemeItems.length > 0
      ? $panelThemeItems
      : $('#ctl00_ContentMain_themelist > li');
  $themeItems.each((idx, li) => {
    const numText = cleanText($(li).find('.num').first().text());
    const contentText = cleanText($(li).find('.theme_content').first().text());
    if (numText || contentText) {
      themes.push({
        index: idx + 1,
        label: numText || `${idx + 1}回`,
        title: contentText || numText,
      });
      return;
    }
    const raw = cleanText($(li).text());
    if (!raw) return;
    const m = raw.match(/^(\d+回)\s*(.*)$/);
    const label = m ? m[1] : `${idx + 1}回`;
    const title = m ? cleanText(m[2]) || raw : raw;
    themes.push({ index: idx + 1, label, title });
  });

  // Textbooks (handle rowspan category cell)
  const textbooks = [];
  let currentCategory = '';
  $('#ctl00_ContentMain_ctlGridSyoseki tr').each((_, tr) => {
    const tds = $(tr).find('td');
    if (tds.length === 0) return;
    let bookText = '';
    if (tds.length >= 2) {
      currentCategory = cleanText($(tds[0]).text()) || currentCategory;
      bookText = cleanText($(tds[1]).text());
    } else {
      bookText = cleanText($(tds[0]).text());
    }
    if (!bookText || /登録されている.*はありません/.test(bookText)) return;
    textbooks.push({ category: currentCategory || '教材', title: bookText });
  });

  // Instructor profiles (support multiple instructors per course)
  const staffList = [];
  $('#ctl00_ContentMain_ctlPanelStaffGuideContents section.teacher').each((_, el) => {
    const $teacher = $(el);
    const $nameLink = $teacher.find('h3 a').first();
    const name = cleanText($nameLink.text() || $teacher.find('h3').first().text());
    const profileUrl = tryResolveCcsHref($nameLink.attr('href'), pageUrl);
    const affiliation = extractHtmlWithNewlines($, $teacher.children('p').first()).replace(/\n+/g, ' · ');
    const bio = extractHtmlWithNewlines($, $teacher.find('section div').first());
    const rawPhotoSrc = cleanText($teacher.find('img.teacherphoto').first().attr('src') || '');
    let photoUrl = null;
    if (rawPhotoSrc && !/nopic\.(?:gif|png|jpg|jpeg)/i.test(rawPhotoSrc)) {
      const normalizedSrc = rawPhotoSrc.replace(/^http:\/\/ccs2\.ngu\.ac\.jp\//i, 'https://ccs2.ngu.ac.jp/');
      photoUrl = tryResolveCcsHref(normalizedSrc, pageUrl);
    }
    if (name || affiliation || bio || photoUrl) {
      staffList.push({ name, affiliation, bio, profileUrl, photoUrl });
    }
  });
  const staff = staffList[0] || null;

  // Class changes (休講・補講・教室変更)
  const classChanges = [];
  $('#ctl00_ContentMain_ctlGridKyuHokou tr').each((_, tr) => {
    const $tr = $(tr);
    if ($tr.find('th').length > 0 && $tr.find('td').length === 0) return;
    const tds = $tr.find('td');
    if (tds.length === 0) return;
    const rowText = cleanText($tr.text());
    if (!rowText || /登録されている.*はありません/.test(rowText)) return;

    const date = cleanText($tr.find('td.jdate').first().text() || $(tds[0]).text());
    const period = normalizeFullwidth(cleanText($tr.find('td.yj').first().text() || $(tds[1]).text()));
    const changeRoom = normalizeFullwidth(cleanText($tr.find('td.kname').first().text() || $(tds[2]).text()));
    const status = cleanText($tr.find('td.status').first().text() || $(tds[3]).text());
    const note = cleanText($tr.find('td.biko').first().text() || $(tds[4]).text());

    if (!date && !period && !changeRoom && !status && !note) return;

    const type = /休講/.test(status)
      ? 'cancel'
      : /補講/.test(status)
        ? 'makeup'
        : /教室/.test(status)
          ? 'room'
          : 'other';

    classChanges.push({
      id: `chg-${classChanges.length + 1}`,
      type,
      date,
      period,
      room: changeRoom,
      status: status || '授業変更',
      note,
    });
  });

  return {
    sourceUrl: pageUrl,
    headerTitle,
    courseCode,
    year,
    term,
    room,
    syllabusUrl,
    renrakuUrl,
    sectionLinks,
    classChanges,
    attendance,
    tasks,
    materials,
    classMessages,
    selfStudyLinks,
    themes,
    textbooks,
    staff,
    staffList,
  };
}

export function parseCalendarPage(html, pageUrl = CCS_CALENDAR_URL) {
  const $ = cheerio.load(html);
  const $cells = $('#ctl00_ContentMain_ctlTbody td');
  if ($cells.length === 0) {
    throw new Error('CCSカレンダーのテーブルを取得できませんでした。');
  }

  const days = [];
  let activeYear = null;
  let activeMonth = null;

  $cells.each((idx, tdEl) => {
    const $td = $(tdEl);
    const classStr = String($td.attr('class') || '');
    const classTokens = new Set(classStr.split(/\s+/).filter(Boolean));
    const isOtherMonth = classTokens.has('othermonth');
    const isToday = classTokens.has('today');
    const isSaturday = classTokens.has('sat');
    const isSunday = classTokens.has('sun');
    const isHoliday = classTokens.has('holiday');
    const isBreak = classTokens.has('other');
    const isExam = classTokens.has('test');

    const rawHiddenDate = cleanText(
      $td.find('input[type="hidden"]').first().attr('value') ||
        $td.find('input[type="hidden"]').first().val() ||
        ''
    );

    const pText = cleanText($td.find('p').first().text());
    let dayNum = 0;
    let dayLabel = '';
    const pMatch = pText.match(/^(\d{1,2})(?:\s+(.*))?$/);
    if (pMatch) {
      dayNum = Number(pMatch[1]);
      dayLabel = cleanText(pMatch[2] || '');
    }

    let dateIso = '';
    if (/^\d{8}$/.test(rawHiddenDate)) {
      const y = Number(rawHiddenDate.slice(0, 4));
      const m = Number(rawHiddenDate.slice(4, 6));
      const d = Number(rawHiddenDate.slice(6, 8));
      dateIso = `${rawHiddenDate.slice(0, 4)}-${rawHiddenDate.slice(4, 6)}-${rawHiddenDate.slice(6, 8)}`;
      dayNum = dayNum || d;
      if (!isOtherMonth && activeYear === null) {
        activeYear = y;
        activeMonth = m;
      }
    }

    const events = [];
    $td.find('ul > li').each((evIdx, liEl) => {
      const $li = $(liEl);
      const liClass = String($li.attr('class') || '');
      const rawTitle = cleanText($li.text());
      if (!rawTitle) return;

      const $a = $li.find('a').first();
      const rawHref = $a.attr('href');
      const url = tryResolveCcsHref(rawHref, pageUrl);
      const postback = parsePostbackCall($a.attr('onclick') || rawHref || '') || null;

      let courseId = null;
      if (url) {
        const jugyouMatch = url.match(/[?&]jugyou_id=([^&#]+)/i);
        if (jugyouMatch) {
          courseId = decodeURIComponent(jugyouMatch[1]);
        }
      }

      let kind = 'event';
      let period = null;
      let campus = null;
      let title = rawTitle;

      const lecMatch = liClass.match(/\blecture_(\d+)\b/);
      if (lecMatch) {
        kind = 'lecture';
        period = Number(lecMatch[1]);
      } else if (/\bclub\b/.test(liClass)) {
        kind = 'club';
      } else if (courseId || (url && /JP03001\.aspx/i.test(url))) {
        kind = 'lecture';
      } else if (/\bevent\b/.test(liClass) || /チャペル|礼拝/.test(rawTitle)) {
        if (/チャペル|礼拝/.test(rawTitle)) {
          kind = 'chapel';
        } else {
          kind = 'event';
        }
        const bracketMatch = rawTitle.match(/^【([^】]+)】\s*(.*)$/);
        if (bracketMatch) {
          campus = cleanText(bracketMatch[1]);
          title = cleanText(bracketMatch[2]) || rawTitle;
        }
      }

      events.push({
        id: `${dateIso || idx}-ev-${evIdx}`,
        date: dateIso,
        kind,
        title,
        rawTitle,
        campus,
        period,
        url,
        postback,
        courseId,
      });
    });

    days.push({
      date: dateIso || `cell-${idx}`,
      day: dayNum,
      dayLabel,
      isOtherMonth,
      isToday,
      isWeekend: isSaturday || isSunday,
      isSaturday,
      isSunday,
      isHoliday,
      isBreak,
      isExam,
      events,
    });
  });

  if (activeYear === null || activeMonth === null) {
    const mid = days.find((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date));
    if (mid) {
      activeYear = Number(mid.date.slice(0, 4));
      activeMonth = Number(mid.date.slice(5, 7));
    } else {
      const now = new Date();
      activeYear = now.getFullYear();
      activeMonth = now.getMonth() + 1;
    }
  }

  const ym = `${activeYear}${String(activeMonth).padStart(2, '0')}`;
  const label = `${activeYear}年${activeMonth}月`;

  let annualPdfUrl = null;
  $('a[href*="calendar"], a[href*="calender"]').each((_, el) => {
    if (annualPdfUrl) return;
    const href = cleanText($(el).attr('href') || '');
    if (/\.pdf(?:$|\?)/i.test(href)) {
      if (/^https?:\/\/[a-z0-9.-]*ngu\.ac\.jp\//i.test(href)) {
        annualPdfUrl = href;
      } else {
        annualPdfUrl = tryResolveCcsHref(href, pageUrl);
      }
    }
  });

  return {
    sourceUrl: pageUrl,
    ym,
    year: activeYear,
    month: activeMonth,
    label,
    hasPrev: $('#ctl00_ContentMain_ctlBtnLastMonth, [name="ctl00$ContentMain$ctlBtnLastMonth"]').length > 0,
    hasNext: $('#ctl00_ContentMain_ctlBtnNextMonth, [name="ctl00$ContentMain$ctlBtnNextMonth"]').length > 0,
    hasThisMonth: $('#ctl00_ContentMain_ctlBtnThisMonth, [name="ctl00$ContentMain$ctlBtnThisMonth"]').length > 0,
    annualPdfUrl,
    days,
  };
}

export function parseNoticeDetailPage(html, pageUrl = '') {
  const $ = cheerio.load(html);
  const $scope = $('#ctl00_ContentMain').length > 0 ? $('#ctl00_ContentMain') : $.root();

  let title = '';
  let important = false;
  let date = '';
  let endDate = '';
  let sender = '';
  const categories = [];
  let body = '';
  const attachments = [];
  const links = [];
  const seenAtt = new Set();
  const seenLinks = new Set();

  $scope.find('table tr').each((_, tr) => {
    const $cells = $(tr).children('th, td');
    if ($cells.length < 2) return;
    const label = cleanText($($cells[0]).text());
    const $val = $($cells[1]);

    if (label === '掲示日') {
      date = cleanText($val.text());
    } else if (label === '終了日') {
      endDate = cleanText($val.text());
    } else if (label === 'カテゴリ') {
      $val.find('a').each((__, a) => {
        const t = cleanText($(a).text());
        if (t && !categories.includes(t)) categories.push(t);
      });
      if (categories.length === 0) {
        const t = cleanText($val.text());
        if (t) categories.push(t);
      }
    } else if (label === '掲示元') {
      sender = cleanText($val.text());
    } else if (label === '件名') {
      const $clone = $val.clone();
      const $badge = $clone.find('.top-list__notice');
      if ($badge.length > 0) {
        if (/重要/.test($badge.text())) important = true;
        $badge.remove();
      }
      title = cleanText($clone.text());
    } else if (label === '内容') {
      const $area = $val.find('.keijiNaiyouArea').first();
      body = extractHtmlWithNewlines($, $area.length > 0 ? $area : $val);
    } else if (/^添付資料/.test(label)) {
      const $attLinks =
        $val.find('#ctl00_ContentMain_uctlKeijibanDetail1_ctlBulletFile a').length > 0
          ? $val.find('#ctl00_ContentMain_uctlKeijibanDetail1_ctlBulletFile a')
          : $val.find('li a, a');
      $attLinks.each((__, a) => {
        const $a = $(a);
        const href = $a.attr('href');
        const resolved = tryResolveCcsHref(href, pageUrl);
        const rawLabel = cleanText($a.text());
        if (!rawLabel || !resolved || seenAtt.has(resolved)) return;
        seenAtt.add(resolved);
        const sizeMatch = rawLabel.match(/^(.*?)\(([0-9.]+\s*(?:KB|MB|GB|B))\)$/i);
        const name = sizeMatch ? cleanText(sizeMatch[1]) : rawLabel;
        const size = sizeMatch ? sizeMatch[2].replace(/\s+/g, '') : undefined;
        attachments.push({ name: name || rawLabel, size, url: resolved });
      });
    } else if (/^関連[ＵU]ＲＬ$|^関連URL$/i.test(label)) {
      const $urlLinks =
        $val.find('#ctl00_ContentMain_uctlKeijibanDetail1_ctlBulletLink a').length > 0
          ? $val.find('#ctl00_ContentMain_uctlKeijibanDetail1_ctlBulletLink a')
          : $val.find('li a, a');
      $urlLinks.each((__, a) => {
        const $a = $(a);
        const href = cleanText($a.attr('href') || '');
        if (!href || /^javascript:/i.test(href)) return;
        const resolved = /^https?:\/\//i.test(href) ? href : tryResolveCcsHref(href, pageUrl);
        if (!resolved || seenLinks.has(resolved)) return;
        seenLinks.add(resolved);
        const linkLabel = cleanText($a.text()) || resolved;
        links.push({ label: linkLabel, url: resolved });
      });
    }
  });

  if (!body) {
    const $area = $scope.find('.keijiNaiyouArea').first();
    if ($area.length > 0) {
      body = extractHtmlWithNewlines($, $area);
    }
  }

  return {
    url: pageUrl,
    title: title || 'お知らせ',
    important,
    categories,
    sender,
    date,
    endDate,
    body,
    attachments,
    links,
  };
}

function extractMinutePaperError($) {
  const errSelectors = [
    '#ctl00_ContentMain_ctlLabelErr',
    '#ctl00_ContentMain_ctlLabelError',
    '#ctl00_ContentMain_ctlValidationSummary',
    '.err_msg',
    '.error_msg',
  ];
  for (const sel of errSelectors) {
    const t = cleanText($(sel).text());
    if (t) return t;
  }
  let cautionErr = '';
  $('#ctl00_ContentMain_ctlInputArea .caution, #ctl00_ContentMain .caution').each((_, el) => {
    if (cautionErr) return;
    if ($(el).find('#ctl00_ContentMain_ctlAnswerStatus').length > 0) return;
    const t = cleanText($(el).text());
    if (t && !/未回答|回答済/.test(t) && /エラー|入力してください|選択してください|超えて|できません|必須|期限/.test(t)) {
      cautionErr = t;
    }
  });
  return cautionErr || null;
}

function findMinutePaperConfirmAction($, pageUrl) {
  const preferredSelectors = [
    '#ctl00_ContentMain_ctlKakuninEntry',
    '#ctl00_ContentMain_ctlConfirmEntry',
    '#ctl00_ContentMain_ctlBtnEntry',
    '#ctl00_ContentMain_ctlEntry',
    '#ctl00_ContentMain_ctlSubmit',
  ];
  for (const sel of preferredSelectors) {
    const $el = $(sel).first();
    if ($el.length === 0) continue;
    const pb = parsePostbackCall($el.attr('onclick') || $el.attr('href') || '');
    if (pb) return { postback: pb };
    const name = $el.attr('name');
    if (name) return { submitName: name, submitValue: $el.attr('value') || '登録' };
  }

  let found = null;
  $('[id*="ContentMain"] a, [id*="ContentMain"] input[type="submit"], [id*="ContentMain"] button').each((_, el) => {
    if (found) return;
    const $el = $(el);
    const id = $el.attr('id') || '';
    if (/ctlInputEntry|Clear|Back|Cancel|Return/i.test(id)) return;
    const text = cleanText($el.text() || $el.attr('value') || '');
    if (!text || /戻る|キャンセル|修正|クリア/.test(text)) return;
    if (/登録|送信|回答|確定|完了|提出|削除/.test(text)) {
      const pb = parsePostbackCall($el.attr('onclick') || $el.attr('href') || '');
      if (pb) {
        found = { postback: pb };
      } else if ($el.attr('name')) {
        found = { submitName: $el.attr('name'), submitValue: $el.attr('value') || text };
      }
    }
  });
  return found;
}

export function parseMinutePaperPage(html, pageUrl = '') {
  const $ = cheerio.load(html);
  const rawTypeTitle = cleanText($('#ctl00_ContentMain_ctlLabelMeisyouTitle').text());
  const typeLabel = rawTypeTitle.replace(/名称$/, '').trim() || 'MinutePaper';
  const title = cleanText($('#ctl00_ContentMain_ctlLabelMeisyo').text()) || typeLabel;
  const $naiyo = $('#ctl00_ContentMain_ctlLabelNaiyo').first();
  const rawDescription = $naiyo.length ? extractHtmlWithNewlines($, $naiyo) : '';
  const description = rawDescription === '・' ? '' : rawDescription;
  const startDate = cleanText($('#ctl00_ContentMain_ctlLabelStdate').text());
  const dueDate = cleanText($('#ctl00_ContentMain_ctlLabelEddate').text());
  const author = cleanText($('#ctl00_ContentMain_ctlLabelEditUser').text());
  const answerWay = cleanText($('#ctl00_ContentMain_ctlLabelAnswerWay').text());
  const statusText = cleanText($('#ctl00_ContentMain_ctlAnswerStatus').text());
  const alreadyAnswered = /回答済|提出済/.test(statusText);

  const $panel =
    $('#ctl00_ContentMain_ctlPanelContents').length > 0
      ? $('#ctl00_ContentMain_ctlPanelContents')
      : $('#ctl00_ContentMain_ctlInputArea');

  const fields = [];
  const radioGroups = new Map();

  // Detect maxLength hint (e.g. "※3000文字まで入力可能です。")
  const panelText = cleanText($panel.text());
  const maxLenMatch = panelText.match(/(\d+)\s*文字まで/);
  const defaultMaxLen = maxLenMatch ? Number(maxLenMatch[1]) : 3000;

  // Radios
  $panel.find('input[type="radio"][name]').each((_, el) => {
    const $el = $(el);
    const name = $el.attr('name');
    if (!name) return;
    const id = $el.attr('id') || '';
    const value = $el.attr('value') ?? '';
    const checked = $el.is(':checked') || $el.attr('checked') !== undefined;
    let optLabel = '';
    if (id) {
      optLabel = cleanText($panel.find(`label[for="${id}"]`).first().text());
    }
    if (!optLabel) {
      optLabel = cleanText($el.parent('label').text() || $el.next('label, span').text() || value);
    }
    if (!radioGroups.has(name)) {
      const group = { kind: 'radio', name, label: answerWay || '選択', value: '', options: [] };
      radioGroups.set(name, group);
      fields.push(group);
    }
    const group = radioGroups.get(name);
    group.options.push({ value, label: optLabel, checked });
    if (checked) group.value = value;
  });

  // Checkboxes
  $panel.find('input[type="checkbox"][name]').each((_, el) => {
    const $el = $(el);
    const name = $el.attr('name');
    if (!name) return;
    const id = $el.attr('id') || '';
    const value = $el.attr('value') ?? 'on';
    const checked = $el.is(':checked') || $el.attr('checked') !== undefined;
    let optLabel = '';
    if (id) {
      optLabel = cleanText($panel.find(`label[for="${id}"]`).first().text());
    }
    if (!optLabel) {
      optLabel = cleanText($el.parent('label').text() || $el.next('label, span').text() || name);
    }
    fields.push({ kind: 'checkbox', name, id, value, label: optLabel, checked });
  });

  // Selects
  $panel.find('select[name]').each((_, el) => {
    const $el = $(el);
    const name = $el.attr('name');
    if (!name) return;
    const options = [];
    let selectedVal = '';
    $el.find('option').each((__, opt) => {
      const $opt = $(opt);
      const val = $opt.attr('value') ?? cleanText($opt.text());
      const lbl = cleanText($opt.text());
      if ($opt.is(':selected') || $opt.attr('selected') !== undefined) {
        selectedVal = val;
      }
      options.push({ value: val, label: lbl });
    });
    if (!selectedVal && options[0]) selectedVal = options[0].value;
    fields.push({ kind: 'select', name, label: '選択', value: selectedVal, options });
  });

  // Text inputs (excluding submit_dummy)
  $panel.find('input[type="text"][name]').each((_, el) => {
    const $el = $(el);
    const name = $el.attr('name');
    if (!name || name === 'submit_dummy') return;
    fields.push({
      kind: 'text',
      name,
      id: $el.attr('id') || '',
      label: 'その他・自由記入',
      value: $el.attr('value') || '',
    });
  });

  // Textareas
  $panel.find('textarea[name]').each((_, el) => {
    const $el = $(el);
    const name = $el.attr('name');
    if (!name) return;
    const ml = Number($el.attr('maxlength')) || defaultMaxLen;
    fields.push({
      kind: 'textarea',
      name,
      id: $el.attr('id') || '',
      label: '回答',
      value: $el.text() || '',
      maxLength: ml,
    });
  });

  // Entry submit action
  let entryAction = null;
  const $entryBtn = $('#ctl00_ContentMain_ctlInputEntry').first();
  if ($entryBtn.length > 0) {
    const pb = parsePostbackCall($entryBtn.attr('onclick') || $entryBtn.attr('href') || '');
    if (pb) entryAction = { postback: pb };
    else if ($entryBtn.attr('name')) {
      entryAction = { submitName: $entryBtn.attr('name'), submitValue: $entryBtn.attr('value') || '確認画面へ' };
    }
  } else {
    $('[id*="ContentMain"] a, [id*="ContentMain"] input[type="submit"]').each((_, el) => {
      if (entryAction) return;
      const $el = $(el);
      const text = cleanText($el.text() || $el.attr('value') || '');
      if (/確認画面へ|回答する|送信|登録/.test(text)) {
        const pb = parsePostbackCall($el.attr('onclick') || $el.attr('href') || '');
        if (pb) entryAction = { postback: pb };
        else if ($el.attr('name')) {
          entryAction = { submitName: $el.attr('name'), submitValue: $el.attr('value') || text };
        }
      }
    });
  }

  return {
    url: pageUrl,
    typeLabel,
    title,
    description,
    startDate,
    dueDate,
    author,
    answerWay,
    statusText,
    alreadyAnswered,
    fields,
    canSubmit: Boolean(entryAction && fields.length > 0),
    errorMessage: extractMinutePaperError($),
    _entryAction: entryAction,
  };
}

function extractCcsFolderError($) {
  const errSelectors = [
    '#ctl00_ContentMain_ctlLabelErr',
    '#ctl00_ContentMain_ctlLabelError',
    '#ctl00_ContentMain_ctlValidationSummary',
    '.err_msg',
    '.error_msg',
    '.errormessage',
  ];
  for (const sel of errSelectors) {
    const t = cleanText($(sel).text());
    if (t) return t;
  }
  return null;
}

export function parseCcsFolderPage(html, pageUrl = CCS_FOLDER_URL) {
  const $ = cheerio.load(html);
  const $cap = $('#ctl00_ContentMain_ctlFolderCapacity_ctlPanel');
  const capacityText = cleanText($cap.find('p').text());
  const pctText = cleanText($cap.find('.value').text()).replace('%', '');
  const capacityPercent = Number.isFinite(Number(pctText)) ? Number(pctText) : 0;

  const trees = [];
  $('#ctl00_ContentMain_ctlFolderTree_ctlPanel a').each((_, el) => {
    const $a = $(el);
    const href = tryResolveCcsHref($a.attr('href'), pageUrl);
    const label = cleanText($a.text());
    if (!label || !href) return;
    const $li = $a.closest('li');
    trees.push({
      label,
      url: href,
      active: $li.hasClass('current'),
      kind: $li.hasClass('manabi_folder') ? 'manabi' : 'ccs',
    });
  });

  const breadcrumbs = [];
  $('#ctl00_ContentMain_ctlBreadcrumb_ctlPanel li').each((_, el) => {
    const $li = $(el);
    if ($li.find('ul').length > 0) return;
    const $a = $li.find('a').first();
    const label = cleanText(($a.length ? $a.text() : $li.text()).replace(/\|$/, ''));
    if (!label) return;
    const url = $a.length ? tryResolveCcsHref($a.attr('href'), pageUrl) : null;
    breadcrumbs.push({ label, url });
  });

  let addFileUrl = null;
  let addFolderUrl = null;
  let addLinkUrl = null;
  $('#ctl00_ContentMain_ctlEditNavigation a').each((_, el) => {
    const $a = $(el);
    const href = tryResolveCcsHref($a.attr('href'), pageUrl);
    const text = cleanText($a.text());
    if (!href) return;
    if (/TP15012\.aspx/i.test(href) || /ファイル/.test(text)) addFileUrl = href;
    else if (/TP15011\.aspx/i.test(href) || /フォルダ/.test(text)) addFolderUrl = href;
    else if (/TP15013\.aspx/i.test(href) || /リンク/.test(text)) addLinkUrl = href;
  });

  const items = [];
  const seen = new Set();
  const $flexRows = $('#ctl00_ContentMain_ctlFiles ul.flex-list > li.flex-row:not(.flex-row-header)');
  if ($flexRows.length > 0) {
    $flexRows.each((idx, row) => {
      const $row = $(row);
      const checkboxName = $row.find('input[type="checkbox"][name]').first().attr('name') || null;
      const seqNo = $row.find('input[name$="ctlSeqNo"]').first().attr('value') || null;
      const isDirFlag = $row.find('input[name$="ctlIsDirectory"]').first().attr('value') === '1';

      const $nameCell = $row.find('.dsp_name .flex-cell-value').first();
      const $a = ($nameCell.length ? $nameCell : $row.find('.flex-cell-value')).find('a').first();
      if ($a.length === 0) return;

      const rawHref = cleanText($a.attr('href') || '');
      if (!rawHref || /^javascript:/i.test(rawHref)) return;
      const resolvedUrl = /^https?:\/\//i.test(rawHref)
        ? rawHref
        : tryResolveCcsHref(rawHref, pageUrl);
      if (!resolvedUrl) return;

      const name = cleanText($a.text()) || cleanText($nameCell.text());
      if (!name) return;

      let kind = 'file';
      if (isDirFlag || $a.hasClass('folder') || /TP15001\.aspx/i.test(resolvedUrl)) {
        kind = 'folder';
      } else if ($a.hasClass('file') || /Storage\/|download=1/i.test(resolvedUrl)) {
        kind = 'file';
      } else {
        kind = 'link';
      }

      const fileType = cleanText($row.find('.file_type .flex-cell-value').text());
      const size = cleanText($row.find('.file_size .flex-cell-value').text());
      const updatedAt = cleanText($row.find('.edit_datetime .flex-cell-value').text());
      const description = cleanText($row.find('.explanation .flex-cell-value').text());
      const key = `${kind}|${seqNo || ''}|${name}|${resolvedUrl}`;
      if (seen.has(key)) return;
      seen.add(key);

      items.push({
        id: seqNo ? `ccsfl-${seqNo}` : `ccsfl-${idx}-${items.length}`,
        kind,
        name,
        size: size || (fileType ? fileType.toUpperCase() : undefined),
        updatedAt: updatedAt || undefined,
        description: description || undefined,
        url: resolvedUrl,
        downloadUrl: kind === 'file' ? resolvedUrl : null,
        checkboxName,
        seqNo,
      });
    });
  } else {
    const $fileList = $('#file_list');
    if ($fileList.length > 0 && $('#ctl00_ContentMain_ctlNoFiles').length === 0) {
      const $rows = $fileList.find('table tr').length > 0
        ? $fileList.find('table tr')
        : $fileList.find('li');
      $rows.each((idx, row) => {
        const $row = $(row);
        if ($row.find('th').length > 0 && $row.find('td').length === 0) return;
        const $links = $row.find('a');
        if ($links.length === 0) return;

        let primaryLink = null;
        let downloadUrl = null;
        let kind = 'file';

        $links.each((__, a) => {
          const $a = $(a);
          const rawHref = cleanText($a.attr('href') || '');
          if (!rawHref || /^javascript:/i.test(rawHref)) return;
          const resolved = /^https?:\/\//i.test(rawHref) ? rawHref : tryResolveCcsHref(rawHref, pageUrl);
          if (!resolved) return;
          const linkText = cleanText($a.text());
          if (!primaryLink && linkText && !/^(ダウンロード|削除|編集|詳細)$/.test(linkText)) {
            primaryLink = { label: linkText, url: resolved };
          }
          if (/Storage\/|download=1/i.test(resolved) || /ダウンロード/.test(linkText)) {
            downloadUrl = resolved;
          }
        });

        if (!primaryLink) return;
        if (/TP15001\.aspx/i.test(primaryLink.url)) kind = 'folder';
        else if (!downloadUrl && !/ccs2\.ngu\.ac\.jp/i.test(primaryLink.url)) kind = 'link';

        const rowText = cleanText($row.text());
        const sizeMatch = rowText.match(/\b([0-9.,]+\s*(?:KB|MB|GB|B|バイト))\b/i);
        const dateMatch = rowText.match(/\b(20\d{2}\/\d{1,2}\/\d{1,2}(?:\s+\d{1,2}:\d{2})?)\b/);
        const key = `${kind}|${primaryLink.label}|${primaryLink.url}`;
        if (seen.has(key)) return;
        seen.add(key);

        items.push({
          id: `ccsfl-${idx}-${items.length}`,
          kind,
          name: primaryLink.label,
          size: sizeMatch ? sizeMatch[1] : undefined,
          updatedAt: dateMatch ? dateMatch[1] : undefined,
          url: primaryLink.url,
          downloadUrl: downloadUrl || (kind === 'file' ? primaryLink.url : null),
          checkboxName: null,
          seqNo: null,
        });
      });
    }
  }

  return {
    url: pageUrl,
    capacityText,
    capacityPercent,
    trees,
    breadcrumbs,
    addFileUrl,
    addFolderUrl,
    addLinkUrl,
    items,
  };
}
