import test from 'node:test';
import assert from 'node:assert/strict';
import { strToU8, zipSync } from 'fflate';
import { buildGtfs, canReplace, today } from '../functions/gtfs.js';

const old = { start: '20261129', end: '20270206' };
const next = { start: '20270207', end: '20270424' };

test('새 시간표는 시작일이 되어야 바꾼다', () => {
  assert.equal(canReplace(old, next, '20270120'), false);
  assert.equal(canReplace(old, next, '20270206'), false);
  assert.equal(canReplace(old, next, '20270207'), true);
});
test('쓰던 시간표가 없거나 끝났으면 미리 바꾸고, 끝난 시간표로는 바꾸지 않는다', () => {
  assert.equal(canReplace(null, next, '20270120'), true);
  assert.equal(canReplace({ ...old, end: '20270110' }, next, '20270120'), true);
  assert.equal(canReplace(old, old, '20270301'), false);
});
test('날짜는 런던 현지 기준이다', () => {
  assert.equal(today(Date.UTC(2027, 1, 7, 4, 59)), '20270206');
  assert.equal(today(Date.UTC(2027, 1, 7, 5)), '20270207');
});
test('zip을 화면용 파일로 나눈다', () => {
  const zip = zipSync(Object.fromEntries(Object.entries({
    'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nwk,1,1,1,1,1,0,0,20270208,20270209',
    'calendar_dates.txt': 'service_id,date,exception_type\nwk,20270209,2',
    'trips.txt': 'route_id,service_id,trip_id,trip_headsign,direction_id,shape_id\n01,wk,A,"Main, East",0,s',
    'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type\nA,08:00:00,08:00:00,X,1,0\nA,08:05:00,08:05:00,Y,2,1',
    'shapes.txt': 'shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\ns,43,-81,1',
    'stops.txt': 'stop_id,stop_code,stop_name,stop_lat,stop_lon\nX,1,Main - #1,43,-81\nY,2,End,43,-81',
    'routes.txt': 'route_id,route_color\n01,ff0000',
    'feed_info.txt': 'feed_version,feed_start_date,feed_end_date\nv,20270208,20270209',
  }).map(([name, body]) => [name, strToU8(body)])));
  const output = buildGtfs(zip, 'tag');
  assert.deepEqual(output.get('meta.json'), { version: 'v', start: '20270208', end: '20270209', etag: 'tag', dates: { 20270208: ['wk'], 20270209: [] } });
  assert.deepEqual(output.get('stops/X.json'), { headsigns: ['Main, East'], services: { wk: [[28800, 'A', 1, '01', 0, 28800]] } });
  assert.deepEqual(output.get('stops/Y.json'), { headsigns: [], services: {} });
  assert.throws(() => buildGtfs(zipSync({ 'stops.txt': strToU8('stop_id') })));
});
