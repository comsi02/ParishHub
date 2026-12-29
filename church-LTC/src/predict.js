/**
 * 버스는 위치를 약 30초마다 보내므로 받은 위치는 이미 지난 위치입니다.
 * 마지막 위치에서 지난 시간만큼 노선 경로를 따라 앞으로 옮겨 현재 위치를 추정합니다.
 * 버스가 보낸 속도와 직전 구간의 평균 속도를 반씩 쓰는 것이 실제 운행 기록과 가장 잘 맞았습니다.
 */
const RAD = Math.PI / 180;
const METERS = 6371000 * RAD;
/** 경로에서 이보다 벗어난 버스는 우회 중일 수 있어 추정하지 않습니다. */
const OFF_ROUTE = 60;
/** 보고가 끊긴 버스를 계속 앞으로 보내지 않습니다. */
const MAX_AGE = 45;
/** 이보다 오래된 직전 위치로는 속도를 구하지 않습니다. */
const MAX_GAP = 75;
const MAX_SPEED = 28;

/** 경로에 시작점부터의 누적 거리를 붙입니다. */
export function measure(points) {
  const scale = Math.cos((points[0]?.[0] || 0) * RAD);
  const at = [0];
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]];
    at.push(at[i - 1] + Math.hypot(b[0] - a[0], (b[1] - a[1]) * scale) * METERS);
  }
  return { points, at, scale };
}

const turn = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
function headingOf({ points, scale }, i) {
  const [a, b] = [points[i - 1], points[i]];
  return (Math.atan2((b[1] - a[1]) * scale, b[0] - a[0]) / RAD + 360) % 360;
}

/** 지점과 가장 가까운 경로 위 거리. 같은 길을 왕복하는 경로가 있어 진행 방향이 반대인 구간은 뺍니다. */
export function locate(path, [lat, lon], bearing = null) {
  const { points, at, scale } = path;
  let best = { off: Infinity, d: 0 };
  for (let i = 1; i < points.length; i += 1) {
    if (at[i] === at[i - 1] || (bearing !== null && turn(headingOf(path, i), bearing) > 100)) continue;
    const [a, b] = [points[i - 1], points[i]];
    const [dy, dx] = [b[0] - a[0], (b[1] - a[1]) * scale];
    const [y, x] = [lat - a[0], (lon - a[1]) * scale];
    const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));
    const off = Math.hypot(x - dx * t, y - dy * t) * METERS;
    if (off < best.off) best = { off, d: at[i - 1] + (at[i] - at[i - 1]) * t };
  }
  return best;
}

export function pointAt(path, d) {
  const { points, at } = path;
  let i = 1;
  while (i < at.length - 1 && at[i] < d) i += 1;
  const t = Math.max(0, Math.min(1, (d - at[i - 1]) / (at[i] - at[i - 1] || 1)));
  return { point: [0, 1].map((k) => points[i - 1][k] + (points[i][k] - points[i - 1][k]) * t), heading: headingOf(path, i) };
}

/** 버스가 달리는 경로를 고릅니다. 행선지, 방향이 같은 경로를 먼저 보고, 직전에 쓰던 경로를 유지합니다. */
function choose(bus, patterns, before) {
  let best = null;
  for (const pattern of patterns) {
    if (pattern.path.points.length < 2) continue;
    const { off, d } = locate(pattern.path, [bus.lat, bus.lon], bus.bearing);
    if (off > OFF_ROUTE) continue;
    const score = (pattern.headsign === bus.headsign ? 200 : 0) + (pattern.direction === bus.direction ? 100 : 0) + (pattern.path === before ? 30 : 0) - off;
    if (!best || score > best.score) best = { score, path: pattern.path, d };
  }
  return best;
}

/** 새로 받은 위치로 움직임을 정합니다. before는 같은 버스의 직전 움직임입니다. */
export function track(bus, patterns = [], before = null) {
  const motion = { time: bus.time, point: [bus.lat, bus.lon], heading: bus.bearing || 0, path: null, d: 0, speed: 0 };
  const found = choose(bus, patterns, before?.path);
  if (!found) return motion;
  const reported = Math.min(MAX_SPEED, Math.max(0, bus.speed || 0));
  const gap = before ? bus.time - before.time : 0;
  const average = before?.path === found.path && gap > 0 && gap <= MAX_GAP && found.d - before.d > -50
    ? Math.min(MAX_SPEED, Math.max(0, (found.d - before.d) / gap)) : reported;
  return { ...motion, path: found.path, d: found.d, speed: (reported + average) / 2 };
}

/** now(초) 시점의 추정 위치와 진행 방향. 경로를 모르면 마지막으로 받은 위치 그대로입니다. */
export function predict({ path, d, speed, time, point, heading }, now) {
  if (!path) return { point, heading };
  return pointAt(path, d + speed * Math.max(0, Math.min(MAX_AGE, now - time)));
}
