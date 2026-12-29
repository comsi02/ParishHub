/**
 * LTC GTFS-Realtime 프록시.
 * 원본은 HTTP 전용이고 CORS 헤더가 없어 HTTPS 페이지에서 직접 읽을 수 없습니다.
 * Vite 개발 서버와 Cloud Function이 이 모듈을 함께 사용합니다.
 */
const ORIGIN = 'http://gtfs.ltconline.ca';
const FEEDS = {
  trips: '/TripUpdate/TripUpdates.json',
  vehicles: '/Vehicle/VehiclePositions.json',
  alerts: '/Alert/Alerts.json',
};
/** 원본은 10초마다 갱신됩니다. 위치가 덜 밀리도록 그보다 짧게 캐시합니다. */
const FRESH_MS = { trips: 5_000, vehicles: 5_000, alerts: 60_000 };
/** 원본 장애 시 이 시간까지는 마지막 정상 응답을 씁니다. 화면은 timestamp로 지연을 알립니다. */
const STALE_LIMIT_MS = 120_000;
const TRIP_CANCELED = 3;
const STOP_SKIPPED = 1;

export function createLtcApi({ fetch: fetchFn = globalThis.fetch, now = Date.now, onError = () => {} } = {}) {
  const cache = new Map();
  const inflight = new Map();

  async function feed(name) {
    const cached = cache.get(name);
    if (cached && now() - cached.at < FRESH_MS[name]) return cached.data;
    if (!inflight.has(name)) {
      inflight.set(name, download(name).finally(() => inflight.delete(name)));
    }
    try {
      return await inflight.get(name);
    } catch (error) {
      onError(error);
      if (cached && now() - cached.at < STALE_LIMIT_MS) return cached.data;
      throw error;
    }
  }

  async function download(name) {
    const response = await fetchFn(ORIGIN + FEEDS[name], { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`LTC ${name} ${response.status}`);
    const data = await response.json();
    if (!data?.header || !Array.isArray(data.entity)) throw new Error(`LTC ${name}: 예상과 다른 응답`);
    cache.set(name, { at: now(), data });
    return data;
  }

  return async function handle(url) {
    const endpoint = url.pathname.replace(/^\/api\/ltc\//, '').replace(/\/$/, '');
    try {
      if (endpoint === 'arrivals') {
        const stop = url.searchParams.get('stop') || '';
        if (!/^[\w-]{1,32}$/.test(stop)) return reply(400, { error: '정류장 ID가 올바르지 않습니다.' });
        return reply(200, slimArrivals(await feed('trips'), stop), 5);
      }
      if (endpoint === 'vehicles') {
        const [vehicles, trips] = await Promise.all([feed('vehicles'), feed('trips').catch(() => null)]);
        return reply(200, slimVehicles(vehicles, trips), 5);
      }
      if (endpoint === 'alerts') return reply(200, slimAlerts(await feed('alerts')), 60);
      return reply(404, { error: '없는 API입니다.' });
    } catch {
      return reply(502, { error: 'LTC 실시간 정보를 불러오지 못했습니다.' });
    }
  };
}

function reply(status, body, seconds = 0) {
  return { status, body, cache: seconds ? `public, max-age=0, s-maxage=${seconds}` : 'no-store' };
}

const text = (field) => field?.translation?.[0]?.text?.trim() || '';
/** 추가 투입된 버스는 정규 운행과 trip_id가 같고 출발 시각만 다르므로, 셋을 합쳐야 한 운행이 정해집니다. */
const runKey = (trip) => `${trip.trip_id}|${trip.start_date}|${trip.start_time}`;

/** 추가 운행은 ADDED와 DUPLICATED로 두 번 실려 오므로 하나만 남깁니다. */
function tripUpdates(data) {
  const runs = new Map();
  for (const { trip_update: update, is_deleted: deleted } of data?.entity || []) {
    if (update?.trip && !deleted && !runs.has(runKey(update.trip))) runs.set(runKey(update.trip), update);
  }
  return [...runs.values()];
}

/**
 * 운행 중인 모든 트립의 상태와, 요청한 정류장의 예측만 담습니다.
 * `first`(남은 첫 정류장 순번)로 화면에서 이미 지나간 버스를 걸러냅니다.
 */
export function slimArrivals(data, stopId) {
  const trips = tripUpdates(data).map((update) => {
    const stops = update.stop_time_update || [];
    const at = stops.filter((s) => s.stop_id === stopId).map((s) => ({
      seq: s.stop_sequence,
      time: s.departure?.time || s.arrival?.time || null,
      scheduled: s.departure?.schedule_time || s.arrival?.schedule_time || null,
      skipped: s.schedule_relationship === STOP_SKIPPED,
      noPickup: s.stop_time_properties?.pickup_type === 1,
    }));
    return {
      id: update.trip.trip_id,
      date: update.trip.start_date,
      start: update.trip.start_time,
      route: update.trip.route_id,
      first: stops.length ? stops[0].stop_sequence : null,
      canceled: update.trip.schedule_relationship === TRIP_CANCELED,
      ...(at.length && { at, headsign: text(update.trip_properties?.trip_headsign), bus: update.vehicle?.label || '' }),
    };
  });
  return { timestamp: data.header.timestamp, trips };
}

export function slimVehicles(data, tripData) {
  const updates = new Map(tripUpdates(tripData).map((u) => [`${u.trip.trip_id}|${u.vehicle?.id}`, u]));
  const vehicles = [...new Map(data.entity
    .filter((e) => !e.is_deleted && e.vehicle?.position?.latitude && e.vehicle.trip?.route_id)
    .map((e) => [e.vehicle.vehicle?.id || e.vehicle.vehicle?.label, e.vehicle])).values()]
    .map((v) => {
      const update = updates.get(`${v.trip.trip_id}|${v.vehicle?.id}`);
      return {
        id: v.vehicle?.id || v.vehicle?.label,
        label: v.vehicle?.label || '',
        route: v.trip.route_id,
        lat: v.position.latitude,
        lon: v.position.longitude,
        bearing: v.position.bearing,
        speed: v.position.speed,
        direction: v.trip.direction_id,
        time: v.timestamp,
        headsign: text(update?.trip_properties?.trip_headsign),
        delay: currentDelay(update, data.header.timestamp),
      };
    });
  return { timestamp: data.header.timestamp, vehicles };
}

/** 원본의 delay 필드는 0으로 잘못 나올 때가 있어 예측 시각과 시간표 시각의 차이를 직접 구합니다. */
function currentDelay(update, timestamp) {
  const next = update?.stop_time_update?.map((s) => s.arrival || s.departure).find((t) => t?.time >= timestamp);
  return next?.schedule_time ? next.time - next.schedule_time : null;
}

/** 같은 공지가 노선·정류장별로 반복되므로 본문이 같은 것끼리 묶습니다. */
export function slimAlerts(data) {
  const groups = new Map();
  for (const { alert, is_deleted: deleted } of data.entity) {
    if (!alert || deleted) continue;
    const title = text(alert.header_text);
    const body = text(alert.description_text).replace(/\r/g, '').replace(/^[ \t]+/gm, '').replace(/\n{3,}/g, '\n\n');
    const key = `${title}|${body}`;
    const group = groups.get(key) || { title, body, routes: [], stops: [], periods: [] };
    for (const { route_id: route, stop_id: stop } of alert.informed_entity || []) {
      if (route && !group.routes.includes(route)) group.routes.push(route);
      if (stop && !group.stops.includes(stop)) group.stops.push(stop);
    }
    group.periods.push(...(alert.active_period || []).map((p) => [p.start || 0, p.end || 0]));
    groups.set(key, group);
  }
  return { timestamp: data.header.timestamp, alerts: [...groups.values()] };
}
