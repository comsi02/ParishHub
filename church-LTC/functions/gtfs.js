/**
 * LTC 정적 GTFS(zip)를 브라우저용 작은 JSON으로 나눕니다.
 *   meta.json         시간표 유효기간, 날짜별 운행 서비스, 원본 파일 표식(etag)
 *   stops.json        [id, 번호, 이름, 위도, 경도, [노선]]
 *   routes.json       노선 목록과 색상
 *   routes/<id>.json  방면별 노선 경로와 정류장
 *   stops/<id>.json   정류장별 출발 시간표 [시각, 운행번호, 순번, 노선, 행선지, 첫 출발 시각]
 * `npm run gtfs`와 매일 도는 Cloud Function이 이 모듈을 함께 사용합니다.
 */
import { strFromU8, unzipSync } from 'fflate';

const SOURCE = 'https://www.londontransit.ca/gtfsfeed/google_transit.zip';

/** 원본이 knownEtag와 같으면 내려받지 않고 null을 돌려줍니다. */
export async function downloadGtfs(knownEtag) {
  const response = await fetch(SOURCE, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`GTFS 다운로드 실패: ${response.status}`);
  const etag = response.headers.get('etag') || '';
  if (etag && etag === knownEtag) {
    await response.body.cancel();
    return null;
  }
  return { zip: new Uint8Array(await response.arrayBuffer()), etag };
}

export const today = (now = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(now).replaceAll('-', '');

/**
 * LTC는 새 시간표를 시작일보다 몇 주 먼저 올리고, 그 안에 이전 시간표는 없습니다.
 * 쓰던 시간표가 아직 유효하면 새 시간표의 시작일까지 기다립니다.
 */
export function canReplace(current, next, date) {
  if (next.end < date) return false;
  return next.start <= date || !current || current.end < date;
}

function splitLine(line) {
  if (!line.includes('"')) return line.split(',');
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (c === '"' && quoted && line[i + 1] === '"') { cell += '"'; i += 1; }
    else if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) { cells.push(cell); cell = ''; }
    else cell += c;
  }
  return [...cells, cell];
}

const seconds = (value) => {
  const [h, m, s] = value.split(':').map(Number);
  return h * 3600 + m * 60 + s;
};
const round = (value) => Math.round(Number(value) * 1e5) / 1e5;
const tidy = (value) => value.replace(/\s+/g, ' ').trim();
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** 파일 이름 → 내용(객체) Map을 돌려줍니다. 이상한 자료면 예외를 던집니다. */
export function buildGtfs(zip, etag = '') {
  const files = unzipSync(zip);
  function* rows(name) {
    if (!files[name]) throw new Error(`GTFS에 ${name}이 없습니다.`);
    const lines = strFromU8(files[name]).replace(/^\uFEFF/, '').split(/\r?\n/);
    const header = splitLine(lines[0]).map((c) => c.trim());
    for (const line of lines.slice(1)) {
      if (!line) continue;
      const cells = splitLine(line);
      yield Object.fromEntries(header.map((key, i) => [key, (cells[i] ?? '').trim()]));
    }
  }

  // 날짜별 운행 서비스: 요일 기본값에 공휴일 예외를 적용합니다.
  const dates = {};
  for (const row of rows('calendar.txt')) {
    const iso = row.start_date.replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3');
    for (let d = new Date(`${iso}T00:00:00Z`); ; d.setUTCDate(d.getUTCDate() + 1)) {
      const key = d.toISOString().slice(0, 10).replaceAll('-', '');
      if (key > row.end_date) break;
      dates[key] ??= new Set();
      if (row[DAYS[d.getUTCDay()]] === '1') dates[key].add(row.service_id);
    }
  }
  for (const row of rows('calendar_dates.txt')) {
    dates[row.date] ??= new Set();
    if (row.exception_type === '1') dates[row.date].add(row.service_id);
    else dates[row.date].delete(row.service_id);
  }

  const trips = new Map();
  for (const row of rows('trips.txt')) trips.set(row.trip_id, { ...row, stops: [] });
  for (const row of rows('stop_times.txt')) {
    const time = row.departure_time || row.arrival_time;
    trips.get(row.trip_id)?.stops.push({ id: row.stop_id, seq: Number(row.stop_sequence), time: time ? seconds(time) : null, pickup: row.pickup_type !== '1' });
  }

  const boards = new Map();
  const stopRoutes = new Map();
  const patterns = new Map();
  for (const trip of trips.values()) {
    trip.stops.sort((a, b) => a.seq - b.seq);
    const headsign = tidy(trip.trip_headsign);
    for (const stop of trip.stops) {
      if (!stopRoutes.has(stop.id)) stopRoutes.set(stop.id, new Set());
      stopRoutes.get(stop.id).add(trip.route_id);
      if (!stop.pickup || stop.time === null) continue;
      if (!boards.has(stop.id)) boards.set(stop.id, { headsigns: [], services: {} });
      const board = boards.get(stop.id);
      let index = board.headsigns.indexOf(headsign);
      if (index < 0) index = board.headsigns.push(headsign) - 1;
      (board.services[trip.service_id] ??= []).push([stop.time, trip.trip_id, stop.seq, trip.route_id, index, trip.stops[0].time]);
    }
    // 같은 방면에도 단축 운행이 섞여 있어, 가장 자주 다니는 경로를 대표로 씁니다.
    const key = `${trip.route_id}|${trip.direction_id}|${headsign}`;
    if (!patterns.has(key)) patterns.set(key, { route: trip.route_id, direction: Number(trip.direction_id), headsign, shapes: new Map() });
    const { shapes } = patterns.get(key);
    const shape = shapes.get(trip.shape_id) || { count: 0, stops: trip.stops.map((s) => s.id) };
    shape.count += 1;
    shapes.set(trip.shape_id, shape);
  }

  const shapePoints = new Map();
  for (const row of rows('shapes.txt')) {
    if (!shapePoints.has(row.shape_id)) shapePoints.set(row.shape_id, []);
    shapePoints.get(row.shape_id).push([Number(row.shape_pt_sequence), round(row.shape_pt_lat), round(row.shape_pt_lon)]);
  }

  const stops = [...rows('stops.txt')].filter((s) => stopRoutes.has(s.stop_id)).map((s) => [
    s.stop_id, s.stop_code, tidy(s.stop_name.replace(/\s*-\s*#\d+\s*$/, '')), round(s.stop_lat), round(s.stop_lon),
    [...stopRoutes.get(s.stop_id)].sort((a, b) => Number(a) - Number(b)),
  ]);
  const routes = [...rows('routes.txt')]
    .map((r) => ({ id: r.route_id, color: `#${r.route_color || '123a63'}` }))
    .sort((a, b) => Number(a.id) - Number(b.id));
  const [info] = rows('feed_info.txt');

  if (!stops.length || !routes.length || !boards.size || !info) throw new Error('GTFS 내용이 비어 있습니다.');
  for (const id of [...stops.map((s) => s[0]), ...routes.map((r) => r.id)]) {
    if (!/^[\w-]+$/.test(id)) throw new Error(`파일명으로 쓸 수 없는 ID: ${id}`);
  }

  const output = new Map();
  const save = (name, data) => output.set(name, data);
  save('meta.json', {
    version: info.feed_version, start: info.feed_start_date, end: info.feed_end_date, etag,
    dates: Object.fromEntries(Object.entries(dates).map(([date, set]) => [date, [...set]])),
  });
  save('stops.json', stops);
  save('routes.json', routes);
  for (const [id] of stops) {
    const board = boards.get(id) || { headsigns: [], services: {} };
    for (const list of Object.values(board.services)) list.sort((a, b) => a[0] - b[0]);
    save(`stops/${id}.json`, board);
  }
  for (const { id } of routes) {
    const directions = [...patterns.values()].filter((p) => p.route === id).map((p) => {
      const [shapeId, best] = [...p.shapes].sort((a, b) => b[1].count - a[1].count)[0];
      return {
        headsign: p.headsign, direction: p.direction, stops: best.stops,
        count: [...p.shapes.values()].reduce((sum, s) => sum + s.count, 0),
        path: (shapePoints.get(shapeId) || []).sort((a, b) => a[0] - b[0]).map(([, lat, lon]) => [lat, lon]),
      };
    }).sort((a, b) => b.count - a.count);
    save(`routes/${id}.json`, directions);
  }
  return output;
}
