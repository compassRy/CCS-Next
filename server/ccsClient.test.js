import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CcsSessionClient,
  extractCoursesFromHtml,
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
