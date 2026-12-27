import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang } from '../src/i18n.js';
import { delayText, searchStops, upcoming } from '../src/schedule.js';
import { serviceDate, serviceStart } from '../src/time.js';

const day = serviceStart('20261202');
const at = (h, m = 0) => day + h * 3600 + m * 60;
const meta = { dates: { 20261201: ['wk'], 20261202: ['wk'], 20261203: ['wk'] } };
const make = (rows) => ({ headsigns: ['Downtown'], services: { wk: rows } });
const trip = (extra) => ({ id: 'A', date: '20261202', route: '01', start: '08:30:00', first: 1, canceled: false, ...extra });
const run = (rows, trips, now) => upcoming({ board: make(rows), meta, realtime: trips && { trips }, now });
const START = 8 * 3600 + 1800;
const nine = [9 * 3600, 'A', 5, '01', 0, START];

test('서머타임 전환일에도 운행일 기준점이 맞다', () => {
  assert.equal(serviceStart('20261202'), Date.UTC(2026, 11, 2, 5) / 1000);
  assert.equal(serviceStart('20260308') + 8 * 3600, Date.UTC(2026, 2, 8, 12) / 1000);
  assert.equal(serviceStart('20261101') + 8 * 3600, Date.UTC(2026, 10, 1, 13) / 1000);
  assert.equal(serviceDate(Date.UTC(2027, 0, 1, 3) / 1000, 1), '20270101');
});
test('실시간이 없으면 시간표를 쓰고 지난 버스는 뺀다', () => {
  const [first] = run([[8 * 3600, 'Z', 5, '01', 0], nine], null, at(8, 50));
  assert.equal(first.time, at(9));
  assert.equal(first.live, false);
});
test('늦는 버스는 시간표 시각이 지나도 남는다', () => {
  const [first] = run([nine], [trip({ at: [{ seq: 5, time: at(9, 12) }], bus: '343' })], at(9, 5));
  assert.equal(first.time, at(9, 12));
  assert.equal(first.live, true);
});
test('일찍 지나간 버스는 시간표 시각 전이어도 뺀다', () => {
  assert.ok(!run([nine], [trip({ first: 8 })], at(8, 57)).some((i) => i.date === '20261202'));
});
test('취소와 무정차를 구분한다', () => {
  assert.equal(run([nine], [trip({ canceled: true })], at(8))[0].status, 'canceled');
  assert.equal(run([nine], [trip({ at: [{ seq: 5, time: null, skipped: true }] })], at(8))[0].status, 'skipped');
});
test('자정을 넘긴 막차는 전날 운행일로 계산한다', () => {
  const [first] = run([[24 * 3600 + 1800, 'N', 3, '02', 0]], [], at(0, 10));
  assert.equal(first.time, at(0, 30));
  assert.equal(first.date, '20261201');
});
test('시간표에 없는 실시간 트립도 하차 전용이 아니면 보인다', () => {
  assert.equal(run([], [trip({ headsign: 'X', at: [{ seq: 2, time: at(9) }] })], at(8)).length, 1);
  assert.equal(run([], [trip({ headsign: 'X', at: [{ seq: 2, time: at(9), noPickup: true }] })], at(8)).length, 0);
});
test('지연 표기와 정류장 검색', () => {
  setLang('en');
  assert.equal(delayText(130), '2 min late');
  setLang('ko');
  assert.deepEqual([130, -125, 40, null].map(delayText), ['2분 늦음', '2분 빠름', '정시', '']);
  const stops = [{ code: '20', name: 'Adelaide at Ada NB' }, { code: '120', name: 'Dundas at 20th' }];
  assert.deepEqual(searchStops(stops, '#20').map((s) => s.code), ['20', '120']);
  assert.equal(searchStops(stops, 'ada adelaide').length, 1);
});
test('운행번호가 같은 추가 투입 버스를 정규 운행과 따로 보여준다', () => {
  const regular = trip({ at: [{ seq: 5, time: at(9, 1), scheduled: at(9) }], bus: '581' });
  const extra = trip({ start: '08:20:00', headsign: 'Downtown', at: [{ seq: 5, time: at(8, 58), scheduled: at(8, 50) }], bus: '614' });
  for (const trips of [[regular, extra], [extra, regular]]) {
    const items = run([nine], trips, at(8, 40)).filter((i) => i.date === '20261202');
    assert.deepEqual(items.map((i) => [i.bus, i.time, i.scheduled]), [['614', at(8, 58), at(8, 50)], ['581', at(9, 1), at(9)]]);
  }
  // 추가 버스가 먼저 지나가도 정규 운행은 남습니다.
  const left = run([nine], [trip({ start: '08:20:00', first: 9 }), regular], at(8, 59)).filter((i) => i.date === '20261202');
  assert.deepEqual(left.map((i) => i.bus), ['581']);
});
