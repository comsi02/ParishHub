import test from 'node:test';
import assert from 'node:assert/strict';
import { createLtcApi } from '../functions/ltc.js';

const label = (text) => ({ translation: [{ text }] });
const header = { timestamp: 1000 };
const feeds = {
  TripUpdates: { header, entity: [{ trip_update: { trip: { trip_id: 'A', start_date: '20261202', route_id: '01', schedule_relationship: 0 }, trip_properties: { trip_headsign: label('Downtown') }, vehicle: { id: '3343', label: '343' }, stop_time_update: [
    { stop_sequence: 4, stop_id: 'S1', schedule_relationship: 0, arrival: { time: 1100, delay: 0, schedule_time: 980 }, departure: { time: 1100 } },
    { stop_sequence: 5, stop_id: 'S2', schedule_relationship: 1 }] } }] },
  VehiclePositions: { header, entity: [{ vehicle: { trip: { trip_id: 'A', route_id: '01' }, position: { latitude: 43, longitude: -81, bearing: 9 }, timestamp: 990, vehicle: { id: '3343', label: '343' } } }] },
  Alerts: { header, entity: ['01', '02'].map((route_id) => ({ alert: { header_text: label('DETOUR'), description_text: label('Same\r\n\r\n text'), informed_entity: [{ route_id, stop_id: 'S1' }], active_period: [{ start: 1, end: 2 }] } })) },
};
function setup() {
  const env = { calls: 0, time: 0, down: false };
  const api = createLtcApi({ now: () => env.time, fetch: async (url) => {
    env.calls += 1;
    if (env.down) throw new Error('down');
    return { ok: true, status: 200, json: async () => feeds[url.match(/(\w+)\.json/)[1]] };
  } });
  return { env, get: (path) => api(new URL(path, 'http://x')) };
}

test('정류장 도착 정보와 무정차를 전달한다', async () => {
  const { get } = setup();
  const { body } = await get('/api/ltc/arrivals?stop=S1');
  assert.deepEqual([body.trips[0].first, body.trips[0].at[0].time, body.trips[0].bus], [4, 1100, '343']);
  assert.equal((await get('/api/ltc/arrivals?stop=S2')).body.trips[0].at[0].skipped, true);
});
test('지연은 delay 필드가 아니라 시각 차이로 구한다', async () => {
  const [bus] = (await setup().get('/api/ltc/vehicles')).body.vehicles;
  assert.deepEqual([bus.delay, bus.headsign], [120, 'Downtown']);
});
test('같은 공지를 묶는다', async () => {
  const { alerts } = (await setup().get('/api/ltc/alerts')).body;
  assert.equal(alerts.length, 1);
  assert.deepEqual(alerts[0].routes, ['01', '02']);
  assert.equal(alerts[0].body, 'Same\n\ntext');
});
test('동시 요청은 원본을 한 번만 부르고, 장애 시 2분까지만 이전 값을 쓴다', async () => {
  const { env, get } = setup();
  await Promise.all([get('/api/ltc/arrivals?stop=S1'), get('/api/ltc/arrivals?stop=S2')]);
  assert.equal(env.calls, 1);
  env.down = true;
  env.time = 60_000;
  assert.equal((await get('/api/ltc/arrivals?stop=S1')).status, 200);
  env.time = 130_000;
  assert.equal((await get('/api/ltc/arrivals?stop=S1')).status, 502);
});
test('잘못된 요청을 거절한다', async () => {
  const { get } = setup();
  assert.equal((await get('/api/ltc/arrivals?stop=../x')).status, 400);
  assert.equal((await get('/api/ltc/nope')).status, 404);
});
test('두 번 실려 온 추가 운행은 하나로, 출발 시각이 다른 운행은 따로 다룬다', async () => {
  const saved = { ...feeds };
  const make = (start_time, schedule_relationship, id) => ({ trip_update: { trip: { trip_id: 'A', start_date: '20261202', start_time, route_id: '01', schedule_relationship }, vehicle: { id, label: id }, stop_time_update: [{ stop_sequence: 4, stop_id: 'S1', arrival: { time: 1100, schedule_time: id === '2' ? 800 : 1040 } }] } });
  const bus = (schedule_relationship) => ({ vehicle: { trip: { trip_id: 'A', route_id: '01', schedule_relationship }, position: { latitude: 43, longitude: -81 }, timestamp: 990, vehicle: { id: '2', label: '2' } } });
  feeds.TripUpdates = { header, entity: [make('08:20:00', 1, '2'), make('08:20:00', 6, '2'), make('08:30:00', 0, '1')] };
  feeds.VehiclePositions = { header, entity: [bus(1), bus(6)] };
  const { get } = setup();
  const { trips } = (await get('/api/ltc/arrivals?stop=S1')).body;
  assert.deepEqual(trips.map((x) => [x.start, x.bus]), [['08:20:00', '2'], ['08:30:00', '1']]);
  const { vehicles } = (await get('/api/ltc/vehicles')).body;
  assert.deepEqual(vehicles.map((v) => [v.id, v.delay]), [['2', 300]]);
  Object.assign(feeds, saved);
});
