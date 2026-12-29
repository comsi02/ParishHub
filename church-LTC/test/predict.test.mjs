import test from 'node:test';
import assert from 'node:assert/strict';
import { measure, predict, track } from '../src/predict.js';

// 북쪽으로 약 1.1km 갔다가 같은 길로 돌아오는 경로
const path = measure([[43, -81], [43.01, -81], [43, -81]]);
const patterns = [{ headsign: 'A', direction: 0, path }];
const bus = (extra) => ({ time: 100, lat: 43.002, lon: -81, bearing: 0, speed: 10, headsign: 'A', direction: 0, ...extra });
const near = (actual, expected, limit = 1) => assert.ok(Math.abs(actual - expected) < limit, `${actual} ≠ ${expected}`);
const meters = (lat) => (lat - 43) * 111195;

test('지난 시간만큼 경로를 따라 앞에 그린다', () => {
  near(meters(predict(track(bus(), patterns), 120).point[0]), 222.4 + 200);
});
test('보고된 속도와 직전 구간 평균 속도를 반씩 쓴다', () => {
  const first = track(bus(), patterns);
  near(track(bus({ time: 130, lat: 43.002 + 600 / 111195 }), patterns, first).speed, 15, 0.1);
});
test('같은 길을 왕복하면 진행 방향으로 구분한다', () => {
  const back = predict(track(bus({ bearing: 180 }), patterns), 110);
  near(meters(back.point[0]), 122.4);
  near(back.heading, 180);
});
test('멈춘 버스와 경로를 벗어난 버스는 그대로 둔다', () => {
  near(meters(predict(track(bus({ speed: 0 }), patterns), 130).point[0]), 222.4);
  assert.deepEqual(predict(track(bus({ lon: -81.01 }), patterns), 130).point, [43.002, -81.01]);
});
test('보고가 끊기면 45초에서 멈추고 종점을 넘지 않는다', () => {
  const motion = track(bus({ speed: 5 }), patterns);
  assert.deepEqual(predict(motion, 145), predict(motion, 400));
  assert.deepEqual(predict(track(bus({ bearing: 180, speed: 28 }), patterns), 145).point, [43, -81]);
});
