/**
 * 런던을 남북으로 뻗은 세 도로로 나눈 네 구역(동쪽부터 1~4).
 * london-zones.json: 런던시 경계로 자른 구역 모양과 구분선. 도로가 없는 구간(extended)은 같은 방향으로 이은 선입니다.
 */
import L from 'leaflet';
import { CHURCH } from './church.js';
import { t } from './i18n.js';
import data from './london-zones.json';

const inside = (ring, [lat, lon]) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [[a, b], [c, d]] = [ring[i], ring[j]];
    if (a > lat !== c > lat && lon < (d - b) * (lat - a) / (c - a) + b) hit = !hit;
  }
  return hit;
};
/** 지점이 속한 구역 번호. 런던시 밖이면 0입니다. */
export const zoneOf = (point) => data.zones.findIndex((rings) => rings.some((ring) => inside(ring, point))) + 1;

/** 이름표를 놓을 높이(지도 높이 비율). 앞의 것을 먼저 씁니다. */
const ROWS = [0.3, 0.5, 0.7, 0.15, 0.85];
const STEP = 8;
/** 이름을 다 쓸 폭이 없으면 번호만 씁니다. */
const FULL_WIDTH = 96;
const MIN_WIDTH = 15;

export function drawZones(map, options) {
  data.zones.forEach((rings, i) => L.polygon(rings.map((ring) => [ring]), { ...options, stroke: false, fillOpacity: 1, className: `zone zone-${i + 1}` }).addTo(map));
  for (const { road, extended } of data.dividers) {
    L.polyline([...road, ...extended], { ...options, weight: 7, className: 'zone-edge-glow' }).addTo(map);
    L.polyline(road, { ...options, weight: 3.5, className: 'zone-edge' }).addTo(map);
    L.polyline(extended, { ...options, weight: 3.5, className: 'zone-edge zone-edge-extended' }).addTo(map);
  }
  map.createPane('zoneLabels').style.pointerEvents = 'none';
  const labels = data.zones.map((_, i) => L.marker([0, 0], {
    pane: 'zoneLabels', interactive: false, keyboard: false,
    icon: L.divIcon({ className: `zone-label zone-label-${i + 1}`, iconSize: [120, 40] }),
  }));

  /** 확대해도 어느 구역인지 알 수 있게, 화면에 보이는 부분의 가장 넓은 곳에 이름표를 놓습니다. */
  function placeLabels() {
    const { x: width, y: height } = map.getSize();
    const church = map.latLngToContainerPoint([CHURCH.lat, CHURCH.lon]);
    const best = labels.map(() => ({ size: MIN_WIDTH }));
    for (const row of ROWS) {
      const y = height * row;
      let [zone, start] = [0, 0];
      for (let x = 0; x <= width + STEP; x += STEP) {
        const { lat, lng } = map.containerPointToLatLng([x, y]);
        const next = x > width ? 0 : zoneOf([lat, lng]);
        if (next === zone) continue;
        const middle = (x + start) / 2;
        const behindChurch = Math.abs(middle - church.x) < 120 && y > church.y - 85 && y < church.y + 50;
        const size = Math.min(x - start, 300) * (behindChurch ? 0.2 : 1);
        // 비슷하게 넓으면 앞의 높이를 유지합니다.
        if (zone && size > best[zone - 1].size * (best[zone - 1].at ? 1.25 : 1)) best[zone - 1] = { size, width: x - start, at: [middle, y] };
        [zone, start] = [next, x];
      }
    }
    labels.forEach((label, i) => {
      if (!best[i].at) { label.remove(); return; }
      label.setLatLng(map.containerPointToLatLng(best[i].at)).addTo(map);
      label.getElement().textContent = best[i].width < FULL_WIDTH ? i + 1 : t('zone', i + 1);
    });
  }
  map.on('moveend resize', placeLabels);
  placeLabels();
  return { relabel: placeLabels };
}
