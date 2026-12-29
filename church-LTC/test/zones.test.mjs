import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { zones } = JSON.parse(await readFile(new URL('../src/london-zones.json', import.meta.url)));
const inside = (ring, [lat, lon]) => ring.reduce((hit, [a, b], i) => {
  const [c, d] = ring.at(i - 1);
  return a > lat !== c > lat && lon < (d - b) * (lat - a) / (c - a) + b ? !hit : hit;
}, false);
const find = (point) => zones.flatMap((rings, i) => (rings.some((r) => inside(r, point)) ? [i + 1] : []));

test('도로를 기준으로 구역이 나뉜다', () => {
  assert.deepEqual(find([42.99801, -81.17202]), [1]); // 한인성당
  assert.deepEqual(find([42.9903, -81.2420]), [2]); // Victoria Park 동쪽
  assert.deepEqual(find([43.0096, -81.2737]), [3]); // Western University
  assert.deepEqual(find([42.9560, -81.3300]), [4]); // Byron
  assert.deepEqual(find([42.9232, -81.2015]), [1]); // Sise Rd 동쪽
  assert.deepEqual(find([42.9232, -81.2038]), [2]); // Sise Rd 서쪽
  assert.deepEqual(find([42.9600, -81.2560]), [2]); // Wharncliffe Rd 동쪽
  assert.deepEqual(find([42.9600, -81.2660]), [3]); // Wharncliffe Rd 서쪽
  assert.deepEqual(find([42.9280, -81.2440]), [2]); // White Oak Rd 동쪽
  assert.deepEqual(find([42.9280, -81.2550]), [3]); // White Oak Rd 서쪽
  assert.deepEqual(find([43.2, -81.2]), []);
});
test('모든 정류장이 정확히 한 구역에 속한다', async (context) => {
  let stops;
  try { stops = JSON.parse(await readFile(new URL('../public/gtfs/stops.json', import.meta.url))); } catch { return context.skip('npm run gtfs 필요'); }
  const wrong = stops.filter((s) => find([s[3], s[4]]).length !== 1);
  assert.deepEqual(wrong.map((s) => s[0]), []);
});
