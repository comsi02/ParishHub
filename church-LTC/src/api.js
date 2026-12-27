async function json(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  return response.json();
}

const saved = new Map();
/** 정적 시간표는 한 번 받으면 재사용하고, 실패한 요청은 다시 시도할 수 있게 지웁니다. */
function once(url) {
  if (!saved.has(url)) saved.set(url, json(url).catch((error) => { saved.delete(url); throw error; }));
  return saved.get(url);
}

export const getMeta = () => once('/gtfs/meta.json');
export const getRoutes = () => once('/gtfs/routes.json');
export const getRoute = (id) => once(`/gtfs/routes/${id}.json`);
export const getBoard = (id) => once(`/gtfs/stops/${id}.json`);
export const getStops = async () => (await once('/gtfs/stops.json'))
  .map(([id, code, name, lat, lon, routes]) => ({ id, code, name, lat, lon, routes }));
export const getArrivals = (id) => json(`/api/ltc/arrivals?stop=${encodeURIComponent(id)}`);
export const getVehicles = () => json('/api/ltc/vehicles');
export const getAlerts = () => json('/api/ltc/alerts');
