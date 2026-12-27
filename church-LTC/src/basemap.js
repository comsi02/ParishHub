import L from 'leaflet';
// MapLibre 6은 번들되면 워커 파일을 스스로 찾지 못하므로 주소를 알려 줍니다.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

const STYLE = (dark) => `https://tiles.openfreemap.org/styles/${dark ? 'dark' : 'positron'}`;
const ATTRIBUTION = '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

/**
 * 배경 지도. 용량이 큰 MapLibre는 따로 내려받아 도착 정보가 먼저 뜨게 합니다.
 * WebGL을 쓸 수 없는 기기에서는 OSM 그림 타일로 대신합니다.
 */
export function addBasemap(map, dark) {
  let wanted = dark;
  let gl = null;

  async function load() {
    if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL2를 쓸 수 없습니다.');
    const [{ setWorkerUrl }] = await Promise.all([
      import('maplibre-gl'), import('@maplibre/maplibre-gl-leaflet'), import('maplibre-gl/dist/maplibre-gl.css'),
    ]);
    setWorkerUrl(workerUrl);
    const applied = wanted;
    const layer = L.maplibreGL({ style: STYLE(applied), attributionControl: { customAttribution: ATTRIBUTION }, interactive: false }).addTo(map);
    gl = layer.getMaplibreMap();
    if (wanted !== applied) gl.setStyle(STYLE(wanted));
  }
  load().catch((error) => {
    console.warn('배경 지도를 그림 타일로 대신합니다.', error.message);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, className: 'raster-fallback', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
  });

  return { setDark(value) { wanted = value; gl?.setStyle(STYLE(value)); } };
}
