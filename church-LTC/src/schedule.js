import { t } from './i18n.js';
import { serviceDate, serviceStart } from './time.js';

const HORIZON = 24 * 3600;
/** 예측 시각이 막 지난 버스는 정류장에 서 있을 수 있어 잠시 남겨 둡니다. */
const GRACE = 30;

/** '24:10:00'과 '00:10:00'이 같은 운행을 가리킬 수 있어 하루 안의 초로 맞춥니다. */
const runKey = (id, date, start) => `${id}|${date}|${start % 86400}`;
const toSeconds = (clock) => (clock || '').split(':').reduce((sum, part) => sum * 60 + Number(part), 0);

/**
 * 정적 시간표와 실시간 예측을 합쳐 앞으로 올 버스를 시간순으로 돌려줍니다.
 * realtime이 null이면 시간표만으로 계산합니다.
 */
export function upcoming({ board, meta, realtime, now, limit = 20 }) {
  const live = new Map((realtime?.trips || []).map((t) => [runKey(t.id, t.date, toSeconds(t.start)), t]));
  const used = new Set();
  const result = [];

  // 자정을 넘긴 막차는 전날 운행일에 속하므로 어제부터 봅니다.
  for (const offset of [-1, 0, 1]) {
    const date = serviceDate(now, offset);
    const start = serviceStart(date);
    for (const service of meta.dates[date] || []) {
      for (const [sec, id, seq, route, headsign, begins] of board.services[service] || []) {
        const key = runKey(id, date, begins);
        const trip = live.get(key);
        const scheduled = start + sec;
        const item = { key: `${key}|${seq}`, route, headsign: board.headsigns[headsign], scheduled, date, time: scheduled, live: false, status: 'scheduled', bus: '' };
        const update = trip?.at?.find((u) => u.seq === seq);
        if (update) used.add(`${key}|${seq}`);

        if (trip?.canceled) item.status = 'canceled';
        else if (update?.skipped) item.status = 'skipped';
        else if (update?.time) Object.assign(item, { time: update.time, live: true, status: 'live', bus: trip.bus });
        else if (trip && trip.first !== null && seq < trip.first) continue; // 이미 지나간 버스
        if (item.time >= now - (item.live ? GRACE : 0) && item.time <= now + HORIZON) result.push(item);
      }
    }
  }

  // 시간표 갱신 직후나 추가 투입 버스처럼 정적 자료에 없는 실시간 운행도 빠뜨리지 않습니다.
  for (const [key, trip] of live) {
    for (const u of trip.at || []) {
      if (used.has(`${key}|${u.seq}`) || trip.canceled || u.skipped || u.noPickup || !u.time || u.time < now - GRACE) continue;
      result.push({ key: `${key}|${u.seq}`, route: trip.route, headsign: trip.headsign, scheduled: u.scheduled ?? null, date: trip.date, time: u.time, live: true, status: 'live', bus: trip.bus });
    }
  }
  return result.sort((a, b) => a.time - b.time).slice(0, limit);
}

/** 시간표 대비 차이(분). 1분 안쪽은 정시로 봅니다. */
export function delayText(seconds) {
  if (seconds === null || seconds === undefined) return '';
  const minutes = Math.trunc(seconds / 60);
  if (minutes >= 1) return t('late', minutes);
  if (minutes <= -1) return t('early', -minutes);
  return t('onTime');
}

export function distance(a, b) {
  const rad = Math.PI / 180;
  const x = (b[1] - a[1]) * rad * Math.cos(((a[0] + b[0]) / 2) * rad);
  return Math.hypot(x, (b[0] - a[0]) * rad) * 6371000;
}

export function searchStops(stops, query) {
  const words = query.toLowerCase().replace('#', '').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return stops
    .filter((s) => s.code === words.join('') || words.every((w) => s.name.toLowerCase().includes(w)))
    .sort((a, b) => (b.code === words[0]) - (a.code === words[0]) || a.name.localeCompare(b.name))
    .slice(0, 30);
}
