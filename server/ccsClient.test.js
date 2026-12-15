import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CcsSessionClient,
  applyAlertsToCourses,
  extractCoursesFromHtml,
  parseCalendarPage,
  parseCcsFolderPage,
  parseCourseDetailPage,
  parseMessageDetailPage,
  parseMessagesListPage,
  parseMinutePaperPage,
  parseNoticeDetailPage,
  parsePortalPage,
} from './ccsClient.js';

const BASE_URL = 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Main.aspx';

test('extractCoursesFromHtml parses standard weekly grid with <br>, rowspan, rooms, instructors, and links', () => {
  const html = `
    <html><body>
      <table>
        <tr>
          <th>時限</th><th>月</th><th>火</th><th>水</th><th>木</th><th>金</th>
        </tr>
        <tr>
          <th>1限<br/>09:00-10:30</th>
          <td rowspan="2">
            <a href="Course.aspx?id=101">現代社会学概論</a><br/>
            <span>佐藤 健一</span><br/>
            <span>曙館 201</span>
          </td>
          <td>-</td>
          <td><a href="javascript:__doPostBack('ctl00$btnWed1','')">マーケティング戦略論</a><br/>伊藤 直樹<br/>曙401</td>
          <td></td>
          <td>空きコマ</td>
        </tr>
        <tr>
          <th>2限</th>
          <td>英語コミュニケーションII<br/>M. Carter<br/>クライン館 204</td>
          <td>－</td>
          <td>キリスト教概論<br/>山本 恵子<br/>チャペル講義室</td>
          <td>データサイエンス基礎<br/>鈴木 拓也<br/>希館 PC教室B</td>
        </tr>
      </table>
    </body></html>
  `;

  const courses = extractCoursesFromHtml(html, BASE_URL);
  assert.equal(courses.length, 5);

  const mon1 = courses.find((c) => c.day === 'mon' && c.period === 1);
  assert.ok(mon1);
  assert.equal(mon1.title, '現代社会学概論');
  assert.equal(mon1.instructor, '佐藤 健一');
  assert.equal(mon1.room, '曙館 201');
  assert.equal(mon1.campus, 'しろとり');
  assert.equal(mon1.url, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Course.aspx?id=101');

  // Rowspan cell should not duplicate into period 2 on Monday
  assert.equal(courses.find((c) => c.day === 'mon' && c.period === 2), undefined);

  const wed1 = courses.find((c) => c.day === 'wed' && c.period === 1);
  assert.ok(wed1);
  assert.deepEqual(wed1.postback, { eventTarget: 'ctl00$btnWed1', eventArgument: '' });

  const fri2 = courses.find((c) => c.day === 'fri' && c.period === 2);
  assert.ok(fri2);
  assert.equal(fri2.campus, 'たいほう');
});

test('extractCoursesFromHtml parses transposed timetable grid', () => {
  const html = `
    <html><body>
      <table>
        <tr><th>曜日</th><th>1限</th><th>2限</th><th>3限</th></tr>
        <tr><th>月</th><td>統計学入門<br/>山田 太郎<br/>曙101</td><td>-</td><td>情報倫理<br/>田中 花子<br/>翼202</td></tr>
        <tr><th>火</th><td>-</td><td>ミクロ経済学<br/>中村 誠<br/>曙303</td><td>-</td></tr>
      </table>
    </body></html>
  `;

  const courses = extractCoursesFromHtml(html, BASE_URL);
  assert.equal(courses.length, 3);
  assert.equal(courses[0].day, 'mon');
  assert.equal(courses[0].period, 1);
  assert.equal(courses[0].title, '統計学入門');
  assert.equal(courses[2].day, 'tue');
  assert.equal(courses[2].period, 2);
});

test('extractCoursesFromHtml falls back to list-format schedule', () => {
  const html = `
    <html><body>
      <ul>
        <li>月1限 現代社会学概論 佐藤 曙201</li>
        <li>木3限 地域社会フィールドワーク 小林 曙105</li>
      </ul>
    </body></html>
  `;

  const courses = extractCoursesFromHtml(html, BASE_URL);
  assert.equal(courses.length, 2);
  assert.equal(courses[0].day, 'mon');
  assert.equal(courses[0].period, 1);
  assert.equal(courses[0].title, '現代社会学概論');
  assert.equal(courses[0].room, '曙201');
  assert.equal(courses[1].day, 'thu');
  assert.equal(courses[1].period, 3);
});

test('parsePortalPage extracts courses, notices, alerts, assignments, and marks cancelled/room-changed courses', () => {
  const html = `
    <html>
      <head><title>CCS2 ポータル</title></head>
      <body>
        <header>名学 太郎 さん</header>
        <table>
          <tr><th>時限</th><th>月</th><th>火</th><th>水</th></tr>
          <tr><th>1限</th><td>現代社会学概論<br/>佐藤<br/>曙201</td><td>-</td><td>-</td></tr>
          <tr><th>2限</th><td>メディア社会論<br/>高橋<br/>曙302</td><td>-</td><td>-</td></tr>
        </table>
        <ul>
          <li>2026/12/12 【休講】現代社会学概論 1限 教員出張のため休講</li>
          <li>2026/12/12 【教室変更】メディア社会論 曙302→翼405</li>
          <li>2026/12/18 締切 <a href="Assign.aspx?id=9">第3回レポート提出</a></li>
        </ul>
      </body>
    </html>
  `;

  const parsed = parsePortalPage(html, BASE_URL, '24010842');
  assert.equal(parsed.profile.name, '名学 太郎');
  assert.equal(parsed.courses.length, 2);
  assert.equal(parsed.alerts.length, 2);
  assert.equal(parsed.assignments.length, 1);
  assert.equal(parsed.assignments[0].title, '第3回レポート提出');
  assert.equal(parsed.assignments[0].urgent, true);

  const mon1 = parsed.courses.find((c) => c.day === 'mon' && c.period === 1);
  const mon2 = parsed.courses.find((c) => c.day === 'mon' && c.period === 2);
  assert.equal(mon1.status, 'cancelled');
  assert.equal(mon2.status, 'room_changed');
});

test('CcsSessionClient.buildEnrichedPortal expands frames and auto-fetches timetable candidate when landing has 0 courses', async () => {
  const client = new CcsSessionClient();
  client.userId = '24010842';
  client.authenticated = true;
  client.homeUrl = BASE_URL;

  const framesetHtml = `
    <html>
      <head><title>CCS2 フレーム</title></head>
      <frameset cols="220,*">
        <frame name="menu" src="Menu.aspx" />
        <frame name="main" src="TopInfo.aspx" />
      </frameset>
    </html>
  `;
  const menuHtml = `
    <html><body>
      <nav>
        <a href="MyTimetable.aspx">My時間割</a>
        <a href="NoticeList.aspx">お知らせ一覧</a>
      </nav>
    </body></html>
  `;
  const topInfoHtml = `
    <html>
      <head><title>名学 太郎 さんのポータル</title></head>
      <body>
        <div id="Header">名学 太郎 さん</div>
        <ul><li>2026/12/12 重要 学務課からのお知らせ</li></ul>
      </body>
    </html>
  `;
  const timetableHtml = `
    <html><body>
      <table id="tblTimetable">
        <tr><th>時限</th><th>月</th><th>火</th><th>水</th></tr>
        <tr><th>1限</th><td><a href="Class.aspx?c=1">基礎ゼミ</a><br/>佐藤<br/>翼301</td><td>-</td><td>-</td></tr>
      </table>
    </body></html>
  `;

  client.fetchSubresource = async (url) => {
    if (url.endsWith('Menu.aspx')) {
      return { status: 200, url, contentType: 'text/html', html: menuHtml, formState: null };
    }
    if (url.endsWith('TopInfo.aspx')) {
      return { status: 200, url, contentType: 'text/html', html: topInfoHtml, formState: null };
    }
    if (url.endsWith('MyTimetable.aspx')) {
      return { status: 200, url, contentType: 'text/html', html: timetableHtml, formState: null };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  const portal = await client.buildEnrichedPortal(framesetHtml, BASE_URL);
  assert.equal(portal.profile.name, '名学 太郎');
  assert.equal(portal.courses.length, 1);
  assert.equal(portal.courses[0].title, '基礎ゼミ');
  assert.equal(portal.courses[0].room, '翼301');
  assert.ok(portal.menuLinks.some((m) => m.label === 'My時間割'));

  // Diagnostics must mask userId and userName and never expose cookies/passwords
  const diag = client.getDiagnosticSnapshot();
  assert.equal(diag.parseSummary.coursesCount, 1);
  assert.equal(diag.pages.length, 4);
  const serialized = JSON.stringify(diag);
  assert.equal(serialized.includes('24010842'), false);
  assert.equal(serialized.includes('名学 太郎'), false);
  assert.equal(serialized.includes('[USER_NAME]'), true);
});

test('CcsSessionClient parses exact NGU CCS2 TP01001.aspx and JP02001.aspx flex-list DOM without nav pollution', async () => {
  const client = new CcsSessionClient();
  client.userId = '24010842';
  client.authenticated = true;
  const topUrl = 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP01001.aspx';
  const ttUrl = 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP02001.aspx';
  client.homeUrl = topUrl;

  const tpHtml = `
    <html>
      <head><title>名古屋学院大学 キャンパスコミュニケーションサービス</title></head>
      <body>
        <header id="ctl00_ctlHeader">こんばんは、名学 太郎さん 前回ログイン日時 2026/12/12</header>
        <nav class="headertopbar">
          <a href="TP01001.aspx">ホーム</a>
          <a href="TP15001.aspx">CCSフォルダ</a>
          <a href="../Login/LOGOUT.aspx">ログアウト</a>
        </nav>
        <nav id="ctl00_ctlSideBar" class="sidebar">
          <ul class="sidebarmainmenu-list">
            <li class="sidebarmainmenu-list__item">
              学修支援
              <ul class="sidebarmainmenu-list__sub">
                <li><a href="../Jugyo/JP02001.aspx">時間割・TODO</a></li>
                <li><a href="../Jugyo/JP40001.aspx">履修科目</a></li>
              </ul>
            </li>
            <li class="sidebarmainmenu-list__item">
              個人情報
              <ul class="sidebarmainmenu-list__sub">
                <li><a href="../Joho/KJ01001.aspx">個人情報</a></li>
              </ul>
            </li>
            <li class="sidebarmainmenu-list__item">
              <a href="http://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP04001.aspx">リンク集</a>
            </li>
          </ul>
        </nav>
        <div id="ctl00_ContentMain_ctlCenterColumn">
          <ul>
            <li><a href="TP12001.aspx?news=1">メーテレ上坂アナ来たる</a></li>
          </ul>
        </div>
        <div id="ctl00_ContentMain_ctlMBanner">
          <ul class="top-list">
            <li class="top-list__item">
              <a href="../Jugyo/JP03001.aspx?jugyou_id=101">
                <div class="top-class__date">12/24</div>
                <div class="top-class__title">[木1]地域ゼミ<span class="top-list__notice">補講</span></div>
              </a>
            </li>
          </ul>
        </div>
        <div id="ctl00_ContentMain_ctlLeftColumn">
          <section class="top-contact">
            <ul class="top-list">
              <li class="top-list__item">
                <a href="TP10011.aspx?ren_seq=1">
                  <div class="top-contact__title">【重要】作文課題について<span class="top-list__notice">未読</span></div>
                  <div class="top-contact__date">[月2]日本語表現 12/09</div>
                </a>
              </li>
            </ul>
          </section>
          <section class="top-bbs">
            <ul class="top-list">
              <li class="top-list__item">
                <a href="TP11011.aspx?keiji_seq=2">
                  <div class="top-bbs__date">12/11 広報室</div>
                  <div class="top-bbs__title">学内イベントのご案内<span class="top-list__notice">未読</span></div>
                </a>
              </li>
            </ul>
          </section>
          <section class="top-class">
            <ul class="top-list">
              <li class="top-list__item">
                <a href="TP20001.aspx?id=5">授業改善アンケート 12/13まで</a>
              </li>
            </ul>
          </section>
        </div>
      </body>
    </html>
  `;

  const jpHtml = `
    <html>
      <body>
        <span id="ctl00_ContentMain_ctlLabelThisYear">2026年度</span>
        <a id="ctl00_ContentMain_ctlBtnSpring">春学期</a>
        <a id="ctl00_ContentMain_ctlBtnAutumn" class="selected">秋学期</a>
        <div id="ctl00_ContentMain_ctlGridJikan" class="grid_list">
          <ul class="flex-list">
            <li class="flex-row flex-row-header">
              <div class="flex-item youbiname"><div class="flex-cell-value">曜日</div></div>
            </li>
            <li class="flex-row">
              <div class="flex-item youbiname"><div class="flex-cell-value">月</div></div>
              <div class="flex-item jigenname"><div class="flex-cell-value">２</div></div>
              <div class="flex-item kamokuname"><div class="flex-cell-value"><a href="JP03001.aspx?jugyou_id=78815">日本語表現</a></div></div>
              <div class="flex-item kamoku_bunrui_rname"><div class="flex-cell-value">ス／言語</div></div>
              <div class="flex-item tantoname"><div class="flex-cell-value"><a href="JP30002.aspx?kyoin=00O59">原</a></div></div>
              <div class="flex-item kyousitu"><div class="flex-cell-value">曙６１５</div></div>
              <div class="flex-item pyoubijigen"><div class="flex-cell-value">&nbsp;</div></div>
              <div class="flex-item infoicons"><div class="flex-cell-value"><img src="../../../Common/Images/Service/Icons/info-kyuko-icon_nonactive.png" /></div></div>
              <div class="flex-item syucnt"><div class="flex-cell-value">11/12</div></div>
              <div class="flex-item tani"><div class="flex-cell-value">2</div></div>
              <div class="flex-item repanscnt"><div class="flex-cell-value">&nbsp;</div></div>
              <div class="flex-item enqanscnt"><div class="flex-cell-value">&nbsp;</div></div>
              <div class="flex-item stestkekka"><div class="flex-cell-value">&nbsp;</div></div>
            </li>
            <li class="flex-row">
              <div class="flex-item youbiname"><div class="flex-cell-value">日</div></div>
              <div class="flex-item jigenname"><div class="flex-cell-value">６</div></div>
              <div class="flex-item kamokuname"><div class="flex-cell-value"><a href="JP03001.aspx?jugyou_id=79999">集中特別講義</a></div></div>
              <div class="flex-item kamoku_bunrui_rname"><div class="flex-cell-value">自由選択</div></div>
              <div class="flex-item tantoname"><div class="flex-cell-value">鈴木</div></div>
              <div class="flex-item kyousitu"><div class="flex-cell-value">翼１０１</div></div>
              <div class="flex-item pyoubijigen"><div class="flex-cell-value">&nbsp;</div></div>
              <div class="flex-item infoicons"><div class="flex-cell-value"></div></div>
              <div class="flex-item syucnt"><div class="flex-cell-value">4/4</div></div>
              <div class="flex-item tani"><div class="flex-cell-value">2</div></div>
            </li>
          </ul>
        </div>
        <div id="ctl00_ContentMain_ctlTabelTodo" class="grid_list">
          <ul class="flex-list">
            <li class="flex-row flex-row-header">
              <div class="flex-item todokamoku"><div class="flex-cell-value">科目/区分</div></div>
            </li>
            <li class="flex-row">
              <div class="flex-item todokamoku"><div class="flex-cell-value"><div>データ表現技法</div><div>木3 曙５０８</div></div></div>
              <div class="flex-item category"><div class="flex-cell-value"><img src="../../../Common/Images/Service/Icons/todo-report-icon.png" alt="レポート" /></div></div>
              <div class="flex-item todostdate"><div class="flex-cell-value">2026/12/12</div></div>
              <div class="flex-item todoeddate"><div class="flex-cell-value">2027/01/11</div></div>
              <div class="flex-item todokenmei"><div class="flex-cell-value"><a href="JP24002.aspx?jugyou_id=79900&amp;reseq=38">予習課題提出</a></div></div>
              <div class="flex-item todonaiyou"><div class="flex-cell-value">期限までに提出してください</div></div>
            </li>
            <li class="flex-row">
              <div class="flex-item todokamoku"><div class="flex-cell-value"><div>基礎ゼミ</div></div></div>
              <div class="flex-item category"><div class="flex-cell-value"><img src="../../../Common/Images/Service/Icons/todo-minutepaper-icon.png" alt="アンケート" /></div></div>
              <div class="flex-item todostdate"><div class="flex-cell-value">2026/12/12</div></div>
              <div class="flex-item todoeddate"><div class="flex-cell-value">2027/01/15</div></div>
              <div class="flex-item todokenmei"><div class="flex-cell-value"><a href="JP22002.aspx?jugyou_id=79901&amp;eqkbn=1&amp;eqseq=24">13予習課題</a></div></div>
              <div class="flex-item todonaiyou"><div class="flex-cell-value">回答してください</div></div>
            </li>
            <li class="flex-row">
              <div class="flex-item todokamoku"><div class="flex-cell-value"><div>基礎ゼミ</div></div></div>
              <div class="flex-item category"><div class="flex-cell-value"><img src="../../../Common/Images/Service/Icons/todo-understanding-icon.png" alt="理解度調査" /></div></div>
              <div class="flex-item todostdate"><div class="flex-cell-value">2026/12/12</div></div>
              <div class="flex-item todoeddate"><div class="flex-cell-value">2027/01/15</div></div>
              <div class="flex-item todokenmei"><div class="flex-cell-value"><a href="JP22002.aspx?jugyou_id=79901&amp;eqkbn=2&amp;eqseq=24">13予習課題</a></div></div>
              <div class="flex-item todonaiyou"><div class="flex-cell-value"></div></div>
            </li>
          </ul>
        </div>
        <table id="ctl00_ContentMain_ctlGridTani">
          <tr><th>分類</th><th>履修中科目数</th><th>履修中単位数</th><th>修得単位数</th><th>不足単位数</th></tr>
          <tr><td>合計</td><td>12</td><td>22</td><td>24</td><td>78</td></tr>
          <tr><td>GPA</td><td>2.64</td></tr>
        </table>
      </body>
    </html>
  `;

  client.fetchSubresource = async (url) => {
    if (url === ttUrl) {
      return { status: 200, url, contentType: 'text/html', html: jpHtml, formState: null };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  const portal = await client.buildEnrichedPortal(tpHtml, topUrl);

  // Profile & academic summary
  assert.equal(portal.profile.name, '名学 太郎');
  assert.equal(portal.profile.campus, '');
  assert.equal(portal.profile.department, '');
  assert.equal(portal.profile.year, '2026年度 / 秋学期');
  assert.equal(portal.profile.gpa, 2.64);
  assert.equal(portal.profile.earnedCredits, 24);
  assert.equal(portal.profile.inProgressCredits, 22);
  assert.equal(portal.profile.requiredCredits, 124);

  // Courses from flex-list (including Sunday Period 6)
  assert.equal(portal.courses.length, 2);
  assert.equal(portal.courses[0].day, 'mon');
  assert.equal(portal.courses[0].period, 2);
  assert.equal(portal.courses[0].title, '日本語表現');
  assert.equal(portal.courses[0].room, '曙615');
  assert.equal(portal.courses[0].campus, 'しろとり');
  assert.equal(portal.courses[0].instructor, '原');
  assert.equal(portal.courses[0].credits, 2);
  assert.equal(portal.courses[0].attendedCount, 11);
  assert.equal(portal.courses[0].totalSessions, 12);
  assert.equal(portal.courses[0].attendanceRate, 92);
  assert.equal(portal.courses[0].url, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP03001.aspx?jugyou_id=78815');

  assert.equal(portal.courses[1].day, 'sun');
  assert.equal(portal.courses[1].period, 6);
  assert.equal(portal.courses[1].startTime, '18:10');
  assert.equal(portal.courses[1].endTime, '19:40');
  assert.equal(portal.courses[1].title, '集中特別講義');
  assert.equal(portal.courses[1].room, '翼101');

  // Assignments from ctlTabelTodo (no nav pollution, no surveys, real JP24002 URL)
  assert.equal(portal.assignments.length, 1);
  assert.equal(portal.assignments[0].courseTitle, 'データ表現技法 木3 曙508');
  assert.equal(portal.assignments[0].title, '予習課題提出');
  assert.equal(portal.assignments[0].dueLabel, '01/11 まで');
  assert.equal(portal.assignments[0].urgent, true);
  assert.equal(
    portal.assignments[0].url,
    'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP24002.aspx?jugyou_id=79900&reseq=38'
  );

  // Surveys separated cleanly (including both アンケート and 理解度調査 with same title)
  assert.equal(portal.surveys.length, 3);
  assert.equal(portal.surveys[0].title, '授業改善アンケート');
  assert.equal(portal.surveys[0].dueLabel, '12/13まで');
  assert.equal(portal.surveys[1].title, '13予習課題');
  assert.equal(portal.surveys[1].courseTitle, '基礎ゼミ · アンケート');
  assert.equal(
    portal.surveys[1].url,
    'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP22002.aspx?jugyou_id=79901&eqkbn=1&eqseq=24'
  );
  assert.equal(portal.surveys[2].courseTitle, '基礎ゼミ · 理解度調査');
  assert.equal(
    portal.surveys[2].url,
    'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP22002.aspx?jugyou_id=79901&eqkbn=2&eqseq=24'
  );

  // Notices from ctlLeftColumn BBS only (excluding TP10011 contact-box messages to avoid duplicate with Messages tab)
  assert.equal(portal.notices.length, 1);
  assert.equal(portal.notices[0].title, '学内イベントのご案内');
  assert.equal(portal.notices[0].sender, '広報室');
  assert.equal(portal.notices[0].date, '12/11');
  assert.equal(portal.notices[0].unread, true);
  assert.equal(portal.notices.some((n) => n.url?.includes('TP10011.aspx')), false);
  assert.equal(portal.notices.some((n) => n.title === '時間割・TODO' || n.title === '個人情報'), false);

  // Alerts from ctlMBanner
  assert.equal(portal.alerts.length, 1);
  assert.equal(portal.alerts[0].type, 'makeup');
  assert.equal(portal.alerts[0].course, '[木1]地域ゼミ');
  assert.equal(portal.alerts[0].date, '12/24');

  // Menu links strictly from NGU sidebar/header (no news/notice/alert items, http upgraded to https)
  assert.equal(portal.menuLinks.some((m) => m.label === '時間割・TODO' && m.section === '学修支援'), true);
  assert.equal(portal.menuLinks.some((m) => m.label === '個人情報' && m.section === '個人情報'), true);
  assert.equal(portal.menuLinks.some((m) => m.label === 'CCSフォルダ' && m.section === 'ポータルメニュー'), true);
  assert.equal(
    portal.menuLinks.some(
      (m) => m.label === 'リンク集' && m.url === 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP04001.aspx'
    ),
    true
  );
  assert.equal(portal.menuLinks.some((m) => m.label.includes('メーテレ')), false);
  assert.equal(portal.menuLinks.some((m) => m.label.includes('作文課題')), false);
  assert.equal(portal.menuLinks.some((m) => m.label === 'ホーム' || m.label === 'ログアウト'), false);
});

test('parseMessagesListPage parses TP10001 list, unread counts, pagination, and TP10002 inquiries accurately', () => {
  const tp10001Url = 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP10001.aspx';
  const listHtml = `
    <html><body>
      <nav id="ctl00_ctlSideBar">
        <ul class="sidebarmainmenu-list">
          <li><a href="../Joho/KJ01001.aspx?page=KJ01001">個人情報</a></li>
        </ul>
      </nav>
      <div id="ctl00_ContentMain_ctlSideBar_ctlMenu_ctlMenu">
        <ul>
          <li class="current"><a href="TP10001.aspx">全て(12)</a></li>
          <li><a href="TP10001.aspx?jugyou=1">授業連絡(3)</a></li>
          <li><a href="TP10001.aspx?hitudoku=1">必読情報(9)</a></li>
          <li><a href="TP10002.aspx">問合せ相談(1)</a></li>
          <li><a href="TP10003.aspx">質問・返信(0)</a></li>
        </ul>
      </div>
      <div id="ctl00_ContentMain_ctlDetail_ctlList" class="grid_list renraku_list">
        <ul class="flex-list">
          <li class="flex-row flex-row-header">
            <div class="flex-item msg_kb_name"><div class="flex-cell-value">区分</div></div>
          </li>
          <li class="flex-row">
            <div class="flex-item sortable msg_kb_name">
              <div class="flex-cell-title">区分<a href="TP10001.aspx?sort=type_order&amp;order=desc"></a></div>
              <div class="flex-cell-value">授業連絡</div>
            </div>
            <div class="flex-item sortable disp_datetime">
              <div class="flex-cell-title">連絡日<a href="TP10001.aspx?sort=disp_datetime&amp;order=desc"></a></div>
              <div class="flex-cell-value">2026/12/12</div>
            </div>
            <div class="flex-item sortable from_name">
              <div class="flex-cell-title">連絡元</div>
              <div class="flex-cell-value">山田 太郎</div>
            </div>
            <div class="flex-item sortable kenmei">
              <div class="flex-cell-title">件名<a href="TP10001.aspx?sort=kenmei&amp;order=desc"></a></div>
              <div class="flex-cell-value"><a href="TP10011.aspx?ren_seq=88001">課題の提出方法について - [月1]基礎ゼミ</a></div>
            </div>
            <div class="flex-item sortable status">
              <div class="flex-cell-title">状態</div>
              <div class="flex-cell-value">未読</div>
            </div>
            <div class="flex-item sortable kigen_date">
              <div class="flex-cell-title">掲載期限</div>
              <div class="flex-cell-value">2027/01/15</div>
            </div>
          </li>
          <li class="flex-row">
            <div class="flex-item sortable msg_kb_name">
              <div class="flex-cell-title">区分</div>
              <div class="flex-cell-value">必読情報</div>
            </div>
            <div class="flex-item sortable disp_datetime">
              <div class="flex-cell-title">連絡日</div>
              <div class="flex-cell-value">2026/12/11</div>
            </div>
            <div class="flex-item sortable from_name">
              <div class="flex-cell-title">連絡元</div>
              <div class="flex-cell-value">教務課</div>
            </div>
            <div class="flex-item sortable kenmei">
              <div class="flex-cell-title">件名<a href="TP10001.aspx?sort=kenmei&amp;order=desc"></a></div>
              <div class="flex-cell-value"><a href="TP10011.aspx?ren_seq=88002">冬季休業期間の案内</a></div>
            </div>
            <div class="flex-item sortable status">
              <div class="flex-cell-title">状態</div>
              <div class="flex-cell-value"></div>
            </div>
            <div class="flex-item sortable kigen_date">
              <div class="flex-cell-title">掲載期限</div>
              <div class="flex-cell-value">2026/12/28</div>
            </div>
          </li>
        </ul>
      </div>
      <div class="pager">
        <a href="TP10001.aspx?page=2">2</a>
        <a href="TP10001.aspx?page=5">5</a>
      </div>
    </body></html>
  `;

  const parsed = parseMessagesListPage(listHtml, tp10001Url, 'all', 1);
  assert.deepEqual(parsed.counts, { all: 12, jugyou: 3, hitudoku: 9, soudan: 1, reply: 0 });
  assert.equal(parsed.totalPages, 5);
  assert.equal(parsed.hasPrev, false);
  assert.equal(parsed.hasNext, true);
  assert.equal(parsed.messages.length, 2);

  assert.equal(parsed.messages[0].id, 'msg-88001');
  assert.equal(parsed.messages[0].category, '授業連絡');
  assert.equal(parsed.messages[0].subject, '課題の提出方法について');
  assert.equal(parsed.messages[0].courseName, '[月1]基礎ゼミ');
  assert.equal(parsed.messages[0].sender, '山田 太郎');
  assert.equal(parsed.messages[0].unread, true);
  assert.equal(parsed.messages[0].url, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP10011.aspx?ren_seq=88001');

  assert.equal(parsed.messages[1].subject, '冬季休業期間の案内');
  assert.equal(parsed.messages[1].courseName, '');
  assert.equal(parsed.messages[1].unread, false);

  const tp10002Url = 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP10002.aspx';
  const soudanHtml = `
    <html><body>
      <a id="ctl00_ContentMain_ctlDetail_ctlCreate" href="TP10122.aspx?mode=add">相談を作成する</a>
      <div id="ctl00_ContentMain_ctlDetail_ctlList">
        <ul class="flex-list">
          <li class="flex-row flex-row-header"></li>
          <li class="flex-row closed">
            <div class="flex-item disp_datetime"><div class="flex-cell-value">2026/11/05</div></div>
            <div class="flex-item soudan_bunrui_name"><div class="flex-cell-value">[木4]演習A</div></div>
            <div class="flex-item kenmei"><div class="flex-cell-value"><a href="TP10121.aspx?soudan_seq=4401">欠席連絡</a></div></div>
            <div class="flex-item status"><div class="flex-cell-value"><span class="closed">終了</span></div></div>
          </li>
        </ul>
      </div>
    </body></html>
  `;

  const parsedSoudan = parseMessagesListPage(soudanHtml, tp10002Url, 'soudan', 1);
  assert.equal(parsedSoudan.composeUrl, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP10122.aspx?mode=add');
  assert.equal(parsedSoudan.messages.length, 1);
  assert.equal(parsedSoudan.messages[0].kind, 'inquiry');
  assert.equal(parsedSoudan.messages[0].courseName, '[木4]演習A');
  assert.equal(parsedSoudan.messages[0].closed, true);
});

test('parseMessageDetailPage parses TP10011 body newlines, attachments, links, replyUrl, and TP10121 inquiry details', () => {
  const detailUrl = 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP10011.aspx?ren_seq=88001';
  const detailHtml = `
    <html><body>
      <div id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo">
        <table>
          <tr><td><span id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlRenSeq">88001</span></td></tr>
          <tr><td><span id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlEntryDatetime">2026/12/12 10:33</span></td></tr>
          <tr><td><span id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlUserSimei">山田 太郎</span></td></tr>
          <tr id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlRelationNameRow">
            <td><span id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlRelationName">[月1]基礎ゼミ</span></td>
          </tr>
          <tr><td><span id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlKenmei">課題提出の案内</span></td></tr>
          <tr><td><span id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlKigenDate">2027/01/15</span></td></tr>
          <tr><td><span id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlNaiyou">1行目の連絡です。<br/>2行目の補足です。<br/><br/>よろしくお願いします。</span></td></tr>
          <tr id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlFuzokuLinkRow">
            <td>
              <ul id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlFuzokuLinks">
                <li><a href="https://example.edu/video1">参考動画</a></li>
                <li><a href="../Jugyo/JP02001.aspx">時間割ページ</a></li>
              </ul>
            </td>
          </tr>
          <tr id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlFuzokuFileRow">
            <td>
              <ul id="ctl00_ContentMain_ctlDetail_ctlRenrakuInfo_ctlFuzokuFiles">
                <li><a href="../../Storage/?key=abc123&amp;download=1">資料.pdf(120KB)</a></li>
              </ul>
            </td>
          </tr>
        </table>
      </div>
      <div id="ctl00_ContentMain_ctlDetail_ctlReplyInfo">
        <div id="ctl00_ContentMain_ctlDetail_ctlReply">
          <a id="ctl00_ContentMain_ctlDetail_ctlReplyLink" href="TP10131.aspx?ren_seq=88001&amp;userid=TEST">返信の登録・削除を行う</a>
        </div>
        登録されている返信情報はありません。
      </div>
    </body></html>
  `;

  const detail = parseMessageDetailPage(detailHtml, detailUrl);
  assert.equal(detail.kind, 'message');
  assert.equal(detail.renSeq, '88001');
  assert.equal(detail.sentAt, '2026/12/12 10:33');
  assert.equal(detail.sender, '山田 太郎');
  assert.equal(detail.courseName, '[月1]基礎ゼミ');
  assert.equal(detail.subject, '課題提出の案内');
  assert.equal(detail.deadline, '2027/01/15');
  assert.equal(detail.body, '1行目の連絡です。\n2行目の補足です。\n\nよろしくお願いします。');
  assert.equal(detail.links.length, 2);
  assert.equal(detail.links[0].isExternal, true);
  assert.equal(detail.links[1].isExternal, false);
  assert.equal(detail.links[1].url, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP02001.aspx');
  assert.equal(detail.attachments.length, 1);
  assert.equal(detail.attachments[0].name, '資料.pdf(120KB)');
  assert.equal(detail.attachments[0].url, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Storage/?key=abc123&download=1');
  assert.equal(detail.replies.length, 0);
  assert.equal(detail.replyUrl, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP10131.aspx?ren_seq=88001&userid=TEST');

  const inquiryUrl = 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP10121.aspx?soudan_seq=4401';
  const inquiryHtml = `
    <html><body>
      <div id="ctl00_ContentMain_ctlDetail">
        <div id="ctl00_ContentMain_ctlDetail_ctlHead">
          <span id="ctl00_ContentMain_ctlDetail_ctlHead_ctlBunrui">[木4]演習A</span>
          <span id="ctl00_ContentMain_ctlDetail_ctlHead_ctlUserSimei">TEST_USER</span>
          <span id="ctl00_ContentMain_ctlDetail_ctlHead_ctlKenmei">欠席連絡</span>
          <span id="ctl00_ContentMain_ctlDetail_ctlHead_ctlStatus">終了</span>
        </div>
        <div class="thread">体調不良のため欠席します。<br/>確認しました。</div>
        <a id="ctl00_ContentMain_ctlDetail_ctlRequestion" href="TP10122.aspx?soudan_seq=4401">再質問する</a>
      </div>
    </body></html>
  `;
  const inq = parseMessageDetailPage(inquiryHtml, inquiryUrl);
  assert.equal(inq.kind, 'inquiry');
  assert.equal(inq.subject, '欠席連絡');
  assert.equal(inq.status, '終了');
  assert.equal(inq.body, '体調不良のため欠席します。\n確認しました。');
  assert.equal(inq.replyUrl, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP10122.aspx?soudan_seq=4401');
});

test('parseCourseDetailPage extracts JP03001 header, attendance, tasks, materials, themes, textbooks, and staff accurately', () => {
  const courseUrl = 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP03001.aspx?jugyou_id=78042';
  const html = `
    <html><body>
      <span id="ctl00_ContentMain_ctlJugyouTitle">木3限 データ表現演習</span>
      <span id="ctl00_ContentMain_ctlKamokuNo">科目ナンバー【ＧＤ１３０７】</span>
      <table id="ctl00_ContentMain_ctlTblJugyoInfos">
        <tr><th>年度</th><td>2026</td><th>学期</th><td>秋</td><th>教室</th><td>希７０２</td></tr>
      </table>
      <a id="ctl00_ContentMain_ctlLinkSlbsConfirm" href="SL01002.aspx?jugyou_id=78042">シラバス参照</a>
      <a id="ctl00_ContentMain_ctlLinkRenraku" href="JP03101.aspx?jugyou_id=78042">連絡BOX詳細</a>
      <a id="ctl00_ContentMain_ctlLinkReport" href="JP24001.aspx?jugyou_id=78042">一覧画面</a>
      <a id="ctl00_ContentMain_ctlLinkEnquete" href="JP22001.aspx?jugyou_id=78042&amp;eqkbn=1">一覧画面</a>
      <a id="ctl00_ContentMain_ctlLinkJugyouRikaido" href="JP22001.aspx?jugyou_id=78042&amp;eqkbn=2">一覧画面</a>
      <a id="ctl00_ContentMain_ctlLinkTest" href="../Top/TP21002.aspx?jugyou_id=78042">一覧画面</a>

      <table id="ctl00_ContentMain_ctlGridSyussekiCard">
        <tr><th>出席日</th><th></th></tr>
        <tr><td class="syussekidate">12/07</td><td><span>○</span></td></tr>
        <tr><td class="syussekidate">11/30</td><td><span>▲</span></td></tr>
        <tr><td class="syussekidate">11/23</td><td><span>-</span></td></tr>
      </table>

      <div id="ctl00_ContentMain_ctlPanelReport">
        <ul class="flex-list">
          <li class="flex-row flex-row-header"></li>
          <li class="flex-row">
            <div class="flex-item title"><div class="flex-cell-title">タイトル<a href="?sort=title"></a></div><div class="flex-cell-value">13予習課題</div></div>
            <div class="flex-item st_datetime"><div class="flex-cell-value">2026/12/10 16:09</div></div>
            <div class="flex-item states"><div class="flex-cell-value">受付中</div></div>
            <div class="flex-item ed_datetime"><div class="flex-cell-value">2026/12/14 22:00</div></div>
            <div class="flex-item teisyutulink"><div class="flex-cell-title">操作<a href="?sort=op"></a></div><div class="flex-cell-value"><a href="JP24002.aspx?jugyou_id=78042&amp;reseq=38">提出する</a></div></div>
            <div class="flex-item gaans nonreport"><div class="flex-cell-value">未</div></div>
          </li>
        </ul>
      </div>

      <div id="ctl00_ContentMain_ctlPanelEnquete">
        <ul class="flex-list">
          <li class="flex-row flex-row-header"></li>
          <li class="flex-row">
            <div class="flex-item title"><div class="flex-cell-value">1210振り返り</div></div>
            <div class="flex-item st_date"><div class="flex-cell-value">2026/12/10 10:21</div></div>
            <div class="flex-item states"><div class="flex-cell-value">締切</div></div>
            <div class="flex-item ed_date"><div class="flex-cell-value">2026/12/10 14:30</div></div>
            <div class="flex-item teisyutulink"><div class="flex-cell-value"><a href="JP22002.aspx?jugyou_id=78042&amp;eqkbn=1&amp;eqseq=23">参照する</a></div></div>
            <div class="flex-item gaans"><div class="flex-cell-value">済</div></div>
          </li>
        </ul>
      </div>

      <div id="ctl00_ContentMain_ctlPanelTest">
        <ul class="flex-list">
          <li class="flex-row flex-row-header"></li>
          <li class="flex-row">
            <div class="flex-item title"><div class="flex-cell-value">中間小テスト</div></div>
            <div class="flex-item st_datetime"><div class="flex-cell-value">2026/12/03 13:05</div></div>
            <div class="flex-item open_status_name"><div class="flex-cell-value">締切</div></div>
            <div class="flex-item time_limit"><div class="flex-cell-value">10分</div></div>
            <div class="flex-item setumon_cnt"><div class="flex-cell-value">10問</div></div>
            <div class="flex-item detail_link"><div class="flex-cell-value"><a href="../Top/TP21003.aspx?compe_seq=23981">参照する</a></div></div>
            <div class="flex-item answer_status"><div class="flex-cell-value">済</div></div>
          </li>
        </ul>
      </div>

      <div id="ctl00_ContentMain_CtlPanelTextDownloadContents">
        <table class="TextDownloadTable">
          <tr>
            <td class="filename">
              <span class="mark">┣</span>
              <a href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Storage/?key=file1&amp;download=1">
                <img src="../../../Common/Images/Service/Icons/file-icon.png" /><span>第13回資料</span>
              </a>
              <span>（sample13.xlsx）</span>
            </td>
            <td class="TextDownloadExplanation"><span>演習用の元データです。</span></td>
            <td class="TextDownloadOpenDate"><span>12/10公開</span></td>
          </tr>
          <tr>
            <td class="filename">
              <span class="mark">┗</span>
              <a href="https://forms.example.edu/eval">
                <img src="../../../Common/Images/Service/Icons/link-icon.png" /><span>スピーチ評価フォーム</span>
              </a>
            </td>
            <td class="TextDownloadExplanation"><span>フォームから評価してください。</span></td>
            <td class="TextDownloadOpenDate"><span>11/30公開</span></td>
          </tr>
        </table>
      </div>

      <div id="ctl00_ContentMain_CtlPanelFreeFolderContents">
        <table class="TextDownloadTable">
          <tr>
            <td class="filename">
              <span class="mark">┗</span>
              <a href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Storage/?key=free1&amp;download=1">
                <img src="../../../Common/Images/Service/Icons/file-icon.png" /><span>ガイダンス資料</span>
              </a>
              <span>（guidance.pdf）</span>
            </td>
            <td class="TextDownloadExplanation"><span>初回配布資料です。</span></td>
            <td class="TextDownloadUser"><span>山田 太郎</span></td>
          </tr>
        </table>
      </div>

      <ol id="ctl00_ContentMain_themelist" class="clearfix">
        <li>1回ガイダンス</li>
        <li>2回データ集計と可視化</li>
      </ol>

      <table id="ctl00_ContentMain_ctlGridSyoseki">
        <tr><td class="tname">教科書</td><td>『データ表現入門』</td></tr>
        <tr><td class="tname" rowspan="2">参考書</td><td>『統計グラフの実践』</td></tr>
        <tr><td>『視覚化ハンドブック』</td></tr>
      </table>

      <table id="ctl00_ContentMain_ctlGridKyuHokou">
        <tbody>
          <tr class="odd">
            <td class="jdate">12/24</td>
            <td class="yj">木曜１限</td>
            <td class="kname">曙５０１</td>
            <td class="status string">補講</td>
            <td class="biko string">補講備考</td>
          </tr>
        </tbody>
      </table>

      <div id="ctl00_ContentMain_ctlPanelStaffGuideContents">
        <section class="teacher">
          <h3><a href="JP30002.aspx?kyoin=001">山田 太郎</a><img class="teacherphoto" src="http://ccs2.ngu.ac.jp/CCS2/Common/Images/Service/system/nopic.gif" /></h3>
          <p>現代社会学部<br/>教授</p>
          <section><h4>【自己紹介】</h4><div><span>データ分析を担当します。<br/>よろしくお願いします。</span></div></section>
        </section>
        <section class="teacher">
          <h3><a href="JP30002.aspx?kyoin=002">佐藤 花子</a><img class="teacherphoto" src="https://ccs2.ngu.ac.jp/CCS2/WebSite/Storage/?key=photo123" /></h3>
          <p>現代社会学部<br/>准教授</p>
          <section><h4>【自己紹介】</h4><div><span>フィールド調査を担当します。</span></div></section>
        </section>
      </div>
    </body></html>
  `;

  const parsed = parseCourseDetailPage(html, courseUrl);
  assert.equal(parsed.headerTitle, '木3限 データ表現演習');
  assert.equal(parsed.courseCode, 'GD1307');
  assert.equal(parsed.year, '2026');
  assert.equal(parsed.term, '秋');
  assert.equal(parsed.room, '希702');
  assert.equal(parsed.syllabusUrl, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/SL01002.aspx?jugyou_id=78042');
  assert.equal(parsed.renrakuUrl, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP03101.aspx?jugyou_id=78042');
  assert.equal(parsed.attendance.length, 3);
  assert.equal(parsed.attendance[0].status, 'present');
  assert.equal(parsed.attendance[1].status, 'late');
  assert.equal(parsed.attendance[2].status, 'unrecorded');

  assert.equal(parsed.tasks.length, 3);
  assert.equal(parsed.tasks[0].kind, 'report');
  assert.equal(parsed.tasks[0].isOpen, true);
  assert.equal(parsed.tasks[0].isUnsubmitted, true);
  assert.equal(parsed.tasks[0].url, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP24002.aspx?jugyou_id=78042&reseq=38');
  assert.equal(parsed.tasks[2].kind, 'test');
  assert.equal(parsed.tasks[2].meta, '10分 · 10問');

  assert.equal(parsed.materials.length, 3);
  assert.equal(parsed.materials[0].source, 'text_box');
  assert.equal(parsed.materials[0].fileName, 'sample13.xlsx');
  assert.equal(parsed.materials[0].isDownload, true);
  assert.equal(parsed.materials[1].isExternal, true);
  assert.equal(parsed.materials[1].isDownload, false);
  assert.equal(parsed.materials[2].source, 'free_folder');
  assert.equal(parsed.materials[2].meta, '山田 太郎');

  assert.equal(parsed.themes.length, 2);
  assert.equal(parsed.themes[0].label, '1回');
  assert.equal(parsed.themes[0].title, 'ガイダンス');

  assert.equal(parsed.textbooks.length, 3);
  assert.equal(parsed.textbooks[1].category, '参考書');
  assert.equal(parsed.textbooks[2].category, '参考書');
  assert.equal(parsed.textbooks[2].title, '『視覚化ハンドブック』');

  assert.ok(parsed.staff);
  assert.equal(parsed.staff.name, '山田 太郎');
  assert.equal(parsed.staff.affiliation, '現代社会学部 · 教授');
  assert.equal(parsed.staff.bio, 'データ分析を担当します。\nよろしくお願いします。');
  assert.equal(parsed.staff.photoUrl, null);

  assert.equal(parsed.staffList.length, 2);
  assert.equal(parsed.staffList[0].photoUrl, null);
  assert.equal(parsed.staffList[1].name, '佐藤 花子');
  assert.equal(
    parsed.staffList[1].photoUrl,
    'https://ccs2.ngu.ac.jp/CCS2/WebSite/Storage/?key=photo123'
  );

  assert.equal(parsed.classChanges.length, 1);
  assert.deepEqual(parsed.classChanges[0], {
    id: 'chg-1',
    type: 'makeup',
    date: '12/24',
    period: '木曜1限',
    room: '曙501',
    status: '補講',
    note: '補講備考',
  });
});

test('parseCalendarPage extracts chapel events, holidays, breaks, exams, and course links', () => {
  const html = `
    <form method="post" action="TP19001.aspx">
      <a id="ctl00_ContentMain_ctlBtnLastMonth" href="javascript:__doPostBack('ctl00$ContentMain$ctlBtnLastMonth','')">＜</a>
      <a id="ctl00_ContentMain_ctlBtnThisMonth" href="javascript:__doPostBack('ctl00$ContentMain$ctlBtnThisMonth','')">当月</a>
      <a id="ctl00_ContentMain_ctlBtnNextMonth" href="javascript:__doPostBack('ctl00$ContentMain$ctlBtnNextMonth','')">＞</a>
      <a href="https://www2.ngu.ac.jp/kyoumu/calender/2026calendar.pdf">年間カレンダー</a>
      <table>
        <tbody id="ctl00_ContentMain_ctlTbody">
          <tr>
            <td class="othermonth sun holiday">
              <input type="hidden" value="20261129" />
              <p>29</p>
            </td>
            <td class="today normal">
              <input type="hidden" value="20261201" />
              <p>1</p>
              <ul>
                <li class="event"><a href="" class="tdalink">【しろとりチャペル】チャペルアワー：テスト講演</a></li>
                <li class="lecture_2"><a href="/CCS2/WebSite/Jugyou/JP03001.aspx?jugyou_id=C100">統計学</a></li>
                <li class="club"><span>吹奏楽部</span></li>
              </ul>
            </td>
            <td class="holiday">
              <input type="hidden" value="20261225" />
              <p>25 キリスト降誕祭</p>
              <ul>
                <li class="event"><a href="/CCS2/WebSite/Portal/Top/TP02001.aspx?id=5" class="tdalink">【瀬戸チャペル】大学クリスマス礼拝</a></li>
              </ul>
            </td>
            <td class="other">
              <input type="hidden" value="20261228" />
              <p>28 冬季休暇開始</p>
            </td>
            <td class="test">
              <input type="hidden" value="20261223" />
              <p>23 試験予備日</p>
            </td>
          </tr>
        </tbody>
      </table>
    </form>
  `;

  const parsed = parseCalendarPage(html, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP19001.aspx');
  assert.equal(parsed.ym, '202612');
  assert.equal(parsed.year, 2026);
  assert.equal(parsed.month, 12);
  assert.equal(parsed.label, '2026年12月');
  assert.equal(parsed.hasPrev, true);
  assert.equal(parsed.hasNext, true);
  assert.equal(parsed.hasThisMonth, true);
  assert.equal(parsed.annualPdfUrl, 'https://www2.ngu.ac.jp/kyoumu/calender/2026calendar.pdf');
  assert.equal(parsed.days.length, 5);

  const otherDay = parsed.days[0];
  assert.equal(otherDay.isOtherMonth, true);
  assert.equal(otherDay.date, '2026-11-29');

  const today = parsed.days[1];
  assert.equal(today.isToday, true);
  assert.equal(today.isOtherMonth, false);
  assert.equal(today.events.length, 3);
  assert.equal(today.events[0].kind, 'chapel');
  assert.equal(today.events[0].campus, 'しろとりチャペル');
  assert.equal(today.events[0].title, 'チャペルアワー：テスト講演');
  assert.equal(today.events[0].url, null);
  assert.equal(today.events[1].kind, 'lecture');
  assert.equal(today.events[1].period, 2);
  assert.equal(today.events[1].courseId, 'C100');
  assert.equal(today.events[2].kind, 'club');

  const xmas = parsed.days[2];
  assert.equal(xmas.isHoliday, true);
  assert.equal(xmas.dayLabel, 'キリスト降誕祭');
  assert.equal(xmas.events[0].campus, '瀬戸チャペル');
  assert.equal(xmas.events[0].url, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP02001.aspx?id=5');

  assert.equal(parsed.days[3].isBreak, true);
  assert.equal(parsed.days[3].dayLabel, '冬季休暇開始');
  assert.equal(parsed.days[4].isExam, true);
  assert.equal(parsed.days[4].dayLabel, '試験予備日');
});

test('parseCalendarPage classifies exam-day JP03001 course links without lecture_N class as lecture', () => {
  const html = `
    <span id="ctl00_ContentMain_lblThisMonth">2027年1月</span>
    <table>
      <tbody id="ctl00_ContentMain_ctlTbody">
        <tr>
          <td class="exam">
            <span class="day">21</span>
            <ul>
              <li class="exam_item">
                <a href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP03001.aspx?jugyou_id=78704">キリ概説２</a>
              </li>
            </ul>
          </td>
        </tr>
      </tbody>
    </table>
  `;
  const parsed = parseCalendarPage(html, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP19001.aspx');
  assert.equal(parsed.days[0].events.length, 1);
  assert.equal(parsed.days[0].events[0].kind, 'lecture');
  assert.equal(parsed.days[0].events[0].courseId, '78704');
});

test('applyAlertsToCourses matches by jugyou_id and enriches generic status notes with dates', () => {
  const courses = [
    {
      id: 'a',
      title: 'キリスト教概説２',
      day: 'thu',
      period: 1,
      status: 'normal',
      url: 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP03001.aspx?history_token=x&jugyou_id=78704',
    },
    {
      id: 'b',
      title: 'まちづくり演習',
      day: 'thu',
      period: 4,
      status: 'normal',
      statusNote: '補講情報あり',
      url: 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP03001.aspx?history_token=x&jugyou_id=79403',
    },
    {
      id: 'c',
      title: '社会学概論',
      day: 'fri',
      period: 2,
      status: 'normal',
      url: 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP03001.aspx?jugyou_id=70001',
    },
  ];
  const alerts = [
    {
      id: 'al1',
      type: 'makeup',
      course: '[木1]まちづく演',
      detail: '12/24 [木1]まちづく演（補講）',
      date: '12/24',
      url: 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP03001.aspx?jugyou_id=79403',
    },
    {
      id: 'al2',
      type: 'cancel',
      course: '[金2]社会学概論',
      detail: '12/18 [金2]社会学概論（休講）',
      date: '12/18',
      url: 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP03001.aspx?jugyou_id=70001',
    },
  ];

  applyAlertsToCourses(courses, alerts);

  assert.equal(courses[0].statusNote, undefined);
  assert.equal(courses[1].statusNote, '12/24 木曜1限 補講');
  assert.equal(courses[2].status, 'cancelled');
  assert.equal(courses[2].statusNote, '12/18 金曜2限 休講');
});

test('parseCourseDetailPage extracts all 15+ themes across both <ol> lists inside ctlPanelThemeList', () => {
  const firstHalf = Array.from({ length: 8 }, (_, i) =>
    `<li><span class="num">${i + 1}回</span><span class="theme_content">第${i + 1}回テーマ</span></li>`
  ).join('');
  const secondHalf = Array.from({ length: 7 }, (_, i) =>
    `<li><span class="num">${i + 9}回</span><span class="theme_content">第${i + 9}回テーマ</span></li>`
  ).join('');
  const html = `
    <div id="ctl00_ContentMain_ctlPanelThemeList">
      <div><ol id="ctl00_ContentMain_themelist" class="clearfix">${firstHalf}</ol></div>
      <div><ol class="clearfix">${secondHalf}</ol></div>
    </div>
  `;
  const parsed = parseCourseDetailPage(
    html,
    'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP03001.aspx?jugyou_id=78815'
  );
  assert.equal(parsed.themes.length, 15);
  assert.deepEqual(parsed.themes[0], { index: 1, label: '1回', title: '第1回テーマ' });
  assert.deepEqual(parsed.themes[8], { index: 9, label: '9回', title: '第9回テーマ' });
  assert.deepEqual(parsed.themes[14], { index: 15, label: '15回', title: '第15回テーマ' });
});

test('parseNoticeDetailPage extracts TP11011 body, categories, multiple attachments, and links cleanly', () => {
  const html = `
    <div id="ctl00_ContentMain">
      <table>
        <tr><th>掲示日</th><td>2026/12/14 11:00</td></tr>
        <tr><th>カテゴリ</th><td><a href="#">履修</a> <a href="#">注意事項</a></td></tr>
        <tr><th>掲示元</th><td><a href="#">教務課</a></td></tr>
        <tr><th>件名</th><td>【2026秋定期試験】時間割掲示<span class="top-list__notice">重要</span></td></tr>
        <tr><th>終了日</th><td>2027/01/31</td></tr>
        <tr>
          <th>内容</th>
          <td><div class="keijiNaiyouArea">学生のみなさんへ<br><br>時間割を確認してください。</div></td>
        </tr>
        <tr>
          <th>関連ＵＲＬ</th>
          <td>
            <ul id="ctl00_ContentMain_uctlKeijibanDetail1_ctlBulletLink">
              <li><a href="https://example.org/reserve">予約サイト</a></li>
            </ul>
          </td>
        </tr>
        <tr>
          <th>添付資料</th>
          <td>
            <ul id="ctl00_ContentMain_uctlKeijibanDetail1_ctlBulletFile">
              <li><a href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Storage/?key=aaa&amp;download=1">時間割表の注意事項.pdf(100.88KB)</a></li>
              <li><a href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Storage/?key=bbb&amp;download=1">2026年度秋学期定期試験時間割.pdf(1.00MB)</a></li>
            </ul>
          </td>
        </tr>
      </table>
    </div>
  `;
  const parsed = parseNoticeDetailPage(
    html,
    'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP11011.aspx?keiji_seq=11775'
  );
  assert.equal(parsed.title, '【2026秋定期試験】時間割掲示');
  assert.equal(parsed.important, true);
  assert.deepEqual(parsed.categories, ['履修', '注意事項']);
  assert.equal(parsed.sender, '教務課');
  assert.equal(parsed.date, '2026/12/14 11:00');
  assert.equal(parsed.endDate, '2027/01/31');
  assert.equal(parsed.body, '学生のみなさんへ\n\n時間割を確認してください。');
  assert.equal(parsed.attachments.length, 2);
  assert.deepEqual(parsed.attachments[0], {
    name: '時間割表の注意事項.pdf',
    size: '100.88KB',
    url: 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Storage/?key=aaa&download=1',
  });
  assert.deepEqual(parsed.attachments[1], {
    name: '2026年度秋学期定期試験時間割.pdf',
    size: '1.00MB',
    url: 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Storage/?key=bbb&download=1',
  });
  assert.deepEqual(parsed.links, [{ label: '予約サイト', url: 'https://example.org/reserve' }]);
});

test('parseMinutePaperPage extracts JP22002 metadata, textarea, radio options, and submit postback', () => {
  const html = `
    <div id="ctl00_ContentMain_ctlInputArea">
      <table class="grid_list data_list vertical">
        <tr><th><span id="ctl00_ContentMain_ctlLabelMeisyouTitle">MinutePaper名称</span></th><td><span id="ctl00_ContentMain_ctlLabelMeisyo">12/15課題</span></td></tr>
        <tr><th>内容</th><td><span id="ctl00_ContentMain_ctlLabelNaiyo">今日の感想を書いてください。<br>200字以上推奨。</span></td></tr>
        <tr><th>受付開始日</th><td><span id="ctl00_ContentMain_ctlLabelStdate">2026/12/15 10:49</span></td></tr>
        <tr><th>提出期限</th><td><span id="ctl00_ContentMain_ctlLabelEddate">2026/12/15 13:00</span></td></tr>
        <tr><th>登録者</th><td><span id="ctl00_ContentMain_ctlLabelEditUser">水野 晶夫</span></td></tr>
        <tr><th>回答方式</th><td><span id="ctl00_ContentMain_ctlLabelAnswerWay">記述式</span></td></tr>
        <tr><th>回答</th><td>
          <span id="ctl00_ContentMain_ctlAnswerStatus">このMinutePaperは未回答です。</span>
          <div id="ctl00_ContentMain_ctlPanelContents">
            <textarea name="ctl00$ContentMain$ctlTextInput1" id="ctl00_ContentMain_ctlTextInput1"></textarea>
            <span>※3000文字まで入力可能です。</span>
          </div>
        </td></tr>
      </table>
      <a id="ctl00_ContentMain_ctlInputEntry" href="javascript:__doPostBack('ctl00$ContentMain$ctlInputEntry','')">確認画面へ</a>
    </div>
  `;
  const parsed = parseMinutePaperPage(
    html,
    'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Jugyo/JP22002.aspx?jugyou_id=78680&eqkbn=1&eqseq=13'
  );
  assert.equal(parsed.typeLabel, 'MinutePaper');
  assert.equal(parsed.title, '12/15課題');
  assert.equal(parsed.description, '今日の感想を書いてください。\n200字以上推奨。');
  assert.equal(parsed.dueDate, '2026/12/15 13:00');
  assert.equal(parsed.author, '水野 晶夫');
  assert.equal(parsed.alreadyAnswered, false);
  assert.equal(parsed.canSubmit, true);
  assert.equal(parsed.fields.length, 1);
  assert.equal(parsed.fields[0].kind, 'textarea');
  assert.equal(parsed.fields[0].name, 'ctl00$ContentMain$ctlTextInput1');
  assert.equal(parsed.fields[0].maxLength, 3000);
});

test('parsePortalPage excludes student bulletin and ranking tabs from official BBS notices', () => {
  const html = `
    <div id="ctl00_ContentMain_ctlLeftColumn">
      <section class="top-bbs">
        <div class="latest">
          <ul class="top-list">
            <li class="top-list__item">
              <a href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP11011.aspx?keiji_seq=1">
                <span class="top-bbs__date">12/14 教務課</span>
                <span class="top-bbs__title">定期試験時間割掲示</span>
              </a>
            </li>
          </ul>
        </div>
        <div class="student">
          <ul class="top-list">
            <li class="top-list__item">
              <a href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP11011.aspx?keiji_seq=2">
                <span class="top-bbs__date">12/10 現社2年 学生</span>
                <span class="top-bbs__title">フットサルしたい人</span>
              </a>
            </li>
          </ul>
        </div>
        <div class="ranking">
          <ul class="top-list">
            <li class="top-list__item">
              <a href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP11011.aspx?keiji_seq=3">
                <span class="top-bbs__date">11/20 総務課</span>
                <span className="top-bbs__title">古いランキング記事</span>
              </a>
            </li>
          </ul>
        </div>
      </section>
    </div>
  `;
  const parsed = parsePortalPage(html, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP01001.aspx');
  assert.equal(parsed.notices.length, 1);
  assert.equal(parsed.notices[0].title, '定期試験時間割掲示');
});

test('parseCcsFolderPage extracts capacity, trees, breadcrumbs, edit links, and items', () => {
  const html = `
    <div id="ctl00_ContentMain_ctlFolderCapacity_ctlPanel">
      <p>現在100.00MBのうち1.20MB(1.2%)を使用しています。</p>
      <div class="gauge_box"><span class="value">1.2%</span></div>
    </div>
    <div id="ctl00_ContentMain_ctlFolderTree_ctlPanel">
      <ul>
        <li class="dir ccs_folder current"><a href="TP15001.aspx?ccsfl_kb=1">CCSフォルダ</a></li>
        <li class="dir manabi_folder"><a href="TP15001.aspx?ccsfl_kb=5">30G0138_学生</a></li>
      </ul>
    </div>
    <div id="ctl00_ContentMain_ctlBreadcrumb_ctlPanel">
      <ul><li><a href="TP15001.aspx">フォルダ一覧</a></li><li><span class="current">CCSフォルダ</span></li></ul>
    </div>
    <div id="ctl00_ContentMain_ctlEditNavigation">
      <a href="TP15012.aspx?mode=add&amp;ccsfl_kb=1">ファイルを追加</a>
      <a href="TP15011.aspx?mode=add&amp;ccsfl_kb=1">フォルダを作成</a>
      <a href="TP15013.aspx?mode=add&amp;ccsfl_kb=1">リンクURLを作成</a>
    </div>
    <div id="ctl00_ContentMain_ctlFiles">
      <ul class="flex-list">
        <li class="flex-row flex-row-header">
          <div class="flex-item dsp_name"><div class="flex-cell-title">名前<a href="TP15001.aspx?sort=dsp_name"></a></div></div>
        </li>
        <li class="flex-row odd">
          <div class="flex-item is_selected">
            <div class="flex-cell-value">
              <input type="checkbox" name="ctl00$ContentMain$ctlFiles$ctl02$ctlCheckBox" />
              <input type="hidden" name="ctl00$ContentMain$ctlFiles$ctl02$ctlSeqNo" value="525870" />
              <input type="hidden" name="ctl00$ContentMain$ctlFiles$ctl02$ctlIsDirectory" value="0" />
            </div>
          </div>
          <div class="flex-item dsp_name">
            <div class="flex-cell-title">名前<a href="TP15001.aspx?sort=dsp_name"></a></div>
            <div class="flex-cell-value"><a class="file" href="https://ccs2.ngu.ac.jp/CCS2/WebSite/Storage/?key=abc&amp;download=1">report.pdf</a></div>
          </div>
          <div class="flex-item file_size"><div class="flex-cell-value">120KB</div></div>
          <div class="flex-item edit_datetime"><div class="flex-cell-value">2026/12/15 14:00</div></div>
        </li>
      </ul>
    </div>
  `;
  const parsed = parseCcsFolderPage(html, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Top/TP15001.aspx');
  assert.equal(parsed.capacityPercent, 1.2);
  assert.equal(parsed.trees.length, 2);
  assert.equal(parsed.trees[0].active, true);
  assert.equal(parsed.trees[1].kind, 'manabi');
  assert.ok(parsed.addFileUrl?.includes('TP15012.aspx'));
  assert.ok(parsed.addFolderUrl?.includes('TP15011.aspx'));
  assert.ok(parsed.addLinkUrl?.includes('TP15013.aspx'));
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].kind, 'file');
  assert.equal(parsed.items[0].name, 'report.pdf');
  assert.equal(parsed.items[0].size, '120KB');
  assert.equal(parsed.items[0].downloadUrl, 'https://ccs2.ngu.ac.jp/CCS2/WebSite/Storage/?key=abc&download=1');
  assert.equal(parsed.items[0].checkboxName, 'ctl00$ContentMain$ctlFiles$ctl02$ctlCheckBox');
});
