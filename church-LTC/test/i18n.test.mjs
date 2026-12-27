import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MESSAGES, setLang, t } from '../src/i18n.js';
import { formatClock, formatDate } from '../src/time.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('두 언어의 문구가 빠짐없이 짝을 이룬다', () => {
  assert.deepEqual(Object.keys(MESSAGES.ko).sort(), Object.keys(MESSAGES.en).sort());
  for (const key of Object.keys(MESSAGES.ko)) assert.equal(typeof MESSAGES.ko[key], typeof MESSAGES.en[key], key);
});
test('화면 코드가 쓰는 문구가 모두 있고, 번역되지 않은 한글이 남아 있지 않다', () => {
  const sources = ['main', 'map', 'schedule', 'sheet', 'time'].map((n) => read(`../src/${n}.js`));
  const used = [...sources.join('\n').matchAll(/\bt\('(\w+)'/g)].map((m) => m[1]);
  const html = read('../index.html');
  used.push(...[...html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)].map((m) => m[1]));
  assert.ok(used.length > 50);
  for (const key of used) assert.ok(key in MESSAGES.en, key);
  for (const source of sources) {
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    assert.deepEqual(code.match(/.*[가-힣].*/g)?.filter((line) => !line.includes("'한국어'")) ?? [], []);
  }
});
test('언어에 따라 시각, 날짜, 단수·복수를 맞춘다', () => {
  const morning = Date.UTC(2026, 11, 28, 11, 27) / 1000;
  setLang('en');
  assert.match(formatClock(morning), /^6:27\sa\.m\.$/);
  assert.equal(formatDate('20270206'), 'February 6');
  assert.deepEqual([t('busesRunning', 1, '4'), t('busesRunning', 3)], ['1 Route 4 bus running', '3 buses running']);
  setLang('ko');
  assert.equal(formatClock(morning), '오전 6:27');
  assert.equal(formatDate('20270206'), '2월 6일');
  assert.equal(t('busesRunning', 3, '4'), '4번 버스 3대 운행 중');
});
