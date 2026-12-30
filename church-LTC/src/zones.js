/**
 * 런던을 남북으로 뻗은 세 도로로 나눈 네 구역(동쪽부터 1~4). 떨어져 있는 세인트토마스시도 1구역입니다.
 * london-zones.json: 런던시 경계로 자른 구역 모양과 구분선. 도로가 없는 구간(extended)은 같은 방향으로 이은 선입니다.
 */
import L from 'leaflet';
import { CHURCH } from './church.js';
import { t } from './i18n.js';
import { SCHOOLS } from './schools.js';
import data from './london-zones.json';
import stThomas from './st-thomas-boundary.json';

const AREAS = [...data.zones.map((rings, i) => ({ zone: i + 1, rings })), { zone: 1, rings: [stThomas] }];

const inside = (ring, [lat, lon]) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [[a, b], [c, d]] = [ring[i], ring[j]];
    if (a > lat !== c > lat && lon < (d - b) * (lat - a) / (c - a) + b) hit = !hit;
  }
  return hit;
};
/** 지점이 속한 AREAS의 순번(1부터). 어디에도 없으면 0입니다. */
const areaAt = (point) => AREAS.findIndex(({ rings }) => rings.some((ring) => inside(ring, point))) + 1;

/** 이름표를 놓을 높이(지도 높이 비율). 앞의 것을 먼저 씁니다. */
const ROWS = [0.3, 0.5, 0.7, 0.15, 0.4, 0.6, 0.81, 0.22, 0.88];
const STEP = 8;
/** 이름을 다 쓸 폭이 없으면 번호만 씁니다. */
const FULL_WIDTH = 96;
const MIN_WIDTH = 15;

export function drawZones(map, options) {
  AREAS.forEach(({ zone, rings }) => L.polygon(rings.map((ring) => [ring]), { ...options, stroke: false, fillOpacity: 1, className: `zone zone-${zone}` }).addTo(map));
  L.polygon(stThomas, { ...options, fill: false, weight: 7, className: 'zone-edge-glow' }).addTo(map);
  L.polygon(stThomas, { ...options, fill: false, weight: 3, className: 'zone-town' }).addTo(map);
  for (const { road, extended } of data.dividers) {
    L.polyline([...road, ...extended], { ...options, weight: 7, className: 'zone-edge-glow' }).addTo(map);
    L.polyline(road, { ...options, weight: 3.5, className: 'zone-edge' }).addTo(map);
    L.polyline(extended, { ...options, weight: 3.5, className: 'zone-edge zone-edge-extended' }).addTo(map);
  }
  map.createPane('zoneLabels').style.pointerEvents = 'none';
  const labels = AREAS.map(({ zone }) => L.marker([0, 0], {
    pane: 'zoneLabels', interactive: false, keyboard: false,
    icon: L.divIcon({ className: `zone-label zone-label-${zone}`, iconSize: [120, 40] }),
  }));

  /** 확대해도 어느 구역인지 알 수 있게, 화면에 보이는 부분의 가장 넓은 곳에 이름표를 놓습니다. */
  function placeLabels() {
    const { x: width, y: height } = map.getSize();
    const places = [CHURCH, ...SCHOOLS].map(({ lat, lon }) => map.latLngToContainerPoint([lat, lon]));
    const best = labels.map(() => ({ size: MIN_WIDTH }));
    for (const row of ROWS) {
      const y = height * row;
      let [area, start] = [0, 0];
      for (let x = 0; x <= width + STEP; x += STEP) {
        const { lat, lng } = map.containerPointToLatLng([x, y]);
        const next = x > width ? 0 : areaAt([lat, lng]);
        if (next === area) continue;
        const middle = (x + start) / 2;
        const behindPlace = places.some((p) => Math.abs(middle - p.x) < 120 && y > p.y - 85 && y < p.y + 50);
        const size = Math.min(x - start, 300) * (behindPlace ? 0.2 : 1);
        // 비슷하게 넓으면 앞의 높이를 유지합니다.
        if (area && size > best[area - 1].size * (best[area - 1].at ? 1.25 : 1)) best[area - 1] = { size, width: x - start, at: [middle, y] };
        [area, start] = [next, x];
      }
    }
    labels.forEach((label, i) => {
      if (!best[i].at) { label.remove(); return; }
      label.setLatLng(map.containerPointToLatLng(best[i].at)).addTo(map);
      label.getElement().textContent = best[i].width < FULL_WIDTH ? AREAS[i].zone : t('zone', AREAS[i].zone);
    });
  }
  map.on('moveend resize', placeLabels);
  placeLabels();
  return { relabel: placeLabels, bounds: L.latLngBounds(AREAS.flatMap(({ rings }) => rings.flat())) };
}
