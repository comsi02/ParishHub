import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { routes } from '../src/render.js';
import { PHONE_PHOTOS, SEASON_PHOTOS } from '../src/site.js';
import { cleanBody, parseEvents, parsePost } from '../scripts/wordpress.mjs';

const root = new URL('..', import.meta.url);
const pages = new Map([...routes()].map(([path, render]) => [path, render()]));
const inPublic = (path) => existsSync(new URL(`public${path}`, root));

test('모든 페이지에 제목과 h1이 하나씩 있다', () => {
  for (const [path, html] of pages) {
    assert.equal(html.match(/<h1[\s>]/g)?.length, 1, path);
    assert.doesNotMatch(html, /undefined|\[object |NaN|\{\{image/, path);
  }
});

test('내부 링크와 그림이 모두 존재한다', () => {
  for (const [path, html] of pages) {
    for (const [, link] of html.matchAll(/(?:href|src|srcset|data-src)="(\/[^"]*)"/g)) {
      const target = decodeURI(link);
      // 첨부파일은 git에 없으므로 deploy.sh가 따로 확인합니다.
      if (target.startsWith('/src/') || target.startsWith('/files/')) continue;
      assert.ok(pages.has(target.replace(/^\/|\/$/g, '')) || inPublic(target), `${path} → ${target}`);
    }
  }
});

test('예전 홈페이지 사이트맵의 공개 페이지 주소를 그대로 지원한다', () => {
  for (const path of ['church/saint-andrew-kim', 'church/mass-guide', 'news/bulletin', 'parish/gospel-sharing', 'faith/funeral-guide']) {
    assert.ok(pages.has(path), path);
  }
});

test('본문에서 스크립트와 속성을 없앤다', () => {
  const { body, images } = cleanBody('<p onclick="x()">안녕<script>alert(1)</script> <a href="javascript:x">링크</a></p><img src="https://a.b/c.png" onerror="x">');
  assert.equal(body, '<p>안녕 <a>링크</a></p><img src="{{image0}}" alt="" loading="lazy">');
  assert.deepEqual(images, ['https://a.b/c.png']);
});

test('망보드 글을 읽고, 형식이 다르면 오류를 낸다', () => {
  const post = parsePost(`<tr id="mb_bulletin_tr_title"><th>제목</th><td><span style="a">주보 &amp; 공지</span><span style="b">2026-12-05 00:25</span></td></tr>
    <tr id="mb_bulletin_tr_file_download"><td><a onclick="sendBoardFileData(71,'a.pdf');return false;"><span>a.pdf <span class="file-size">(448KB)</span></span></a></td></tr>`, 87);
  assert.equal(post.title, '주보 & 공지');
  assert.deepEqual(post.attachments, [{ id: '71', name: 'a.pdf', size: '448KB' }]);
  assert.throws(() => parsePost('<html></html>', 1));
});

test('행사 시각을 24시간제로 바꾼다', () => {
  const [event] = parseEvents(`<div class="wpem-event-box-col"><div class="post-1"><h3 class="wpem-heading-text">골프</h3>
    <span class="wpem-event-date-time-text"> 2026-06-19 @ 12:00 오후 - 2026-06-19 @ 08:00 오후 </span><span class="wpem-event-location-text">-</span>`);
  assert.equal(event.start, '2026-06-19T12:00');
  assert.equal(event.end, '2026-06-19T20:00');
  assert.equal(event.place, '');
});

test('게시판 JSON에 IP 같은 회원 정보가 없다', () => {
  for (const name of ['notices', 'bulletins', 'youth']) {
    assert.doesNotMatch(readFileSync(new URL(`content/${name}.json`, root), 'utf8'), /\*\*\.|getUserMenu/);
  }
});

const seasonScript = readFileSync(new URL('src/season.js', root), 'utf8');

/** season.js를 브라우저 없이 실행해 정해진 계절을 돌려줍니다. */
function seasonAt(date, { setting = 'auto', search = '' } = {}) {
  const document = { documentElement: { dataset: {} } };
  class FixedDate extends Date { constructor() { super(date); } }
  runInNewContext(seasonScript.replace('SETTING;', `${JSON.stringify(setting)};`),
    { document, window: {}, location: { search }, URLSearchParams, Intl, Date: FixedDate });
  return document.documentElement.dataset.season;
}

test('열두 달이 알맞은 계절이 된다', () => {
  const seasons = Array.from({ length: 12 }, (_, month) => seasonAt(Date.UTC(2027, month, 15, 17)));
  assert.deepEqual(seasons, ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter']);
});

test('계절은 런던(온타리오) 날짜로 바뀐다', () => {
  assert.equal(seasonAt('2027-03-01T04:59:00Z'), 'winter');
  assert.equal(seasonAt('2027-03-01T05:01:00Z'), 'spring');
});

test('계절을 고정하거나 끄거나 미리 볼 수 있다', () => {
  const july = '2027-07-01T17:00:00Z';
  assert.equal(seasonAt(july, { setting: 'winter' }), 'winter');
  assert.equal(seasonAt(july, { setting: '' }), undefined);
  assert.equal(seasonAt(july, { search: '?season=autumn' }), 'autumn');
  assert.equal(seasonAt(july, { search: '?season=none' }), undefined);
  assert.equal(seasonAt(july, { search: '?season=x' }), 'summer');
});

test('계절별 사진이 모두 존재한다', () => {
  for (const [place, photos] of Object.entries(SEASON_PHOTOS)) {
    assert.ok(photos[''], `${place}의 기본 사진`);
    for (const photo of Object.values(photos).flat()) assert.ok(inPublic(photo.src ?? photo), photo.src ?? photo);
  }
});

test('휴대폰용 사진이 모두 존재한다 (없으면 npm run photos)', () => {
  for (const [kind, photos] of Object.entries(PHONE_PHOTOS)) {
    for (const photo of photos) assert.ok(inPublic(`/images/phone/${kind}/${photo.split('/').pop()}`), `${kind} ${photo}`);
  }
});
