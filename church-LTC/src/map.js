import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { addBasemap } from './basemap.js';
import boundary from './london-boundary.json';
import { CHURCH, churchIcon } from './church.js';
import { esc, inkOn, routeName } from './format.js';
import { t } from './i18n.js';
import { predict, track } from './predict.js';
import { delayText, distance } from './schedule.js';
import { drawZones } from './zones.js';
import { StopMarker, selectedStopIcon, stopStyle } from './stop-marker.js';

const LONDON = [42.9849, -81.2453];
const STOP_ZOOM = 14;
/** 이 단계까지 축소하면 도시 전체를 보는 것으로 보고 버스를 작게 그립니다. */
const FAR_ZOOM = 12;
/** 새 위치를 받으면 추정과 어긋난 만큼을 이 시간에 걸쳐 부드럽게 바로잡습니다. */
const CORRECT_MS = 2500;
/** 이보다 많이 어긋나면 미끄러뜨리지 않고 바로 옮깁니다. */
const JUMP_METERS = 500;
const FRAME_MS = 50;
const BUS_SIZE = [40, 28];

/** 번호가 뒤집히지 않도록 차체는 고정하고, 화살표만 직사각형 둘레를 따라 진행 방향에 둡니다. */
function headingStyle(bearing) {
  const degrees = Number(bearing) || 0;
  const [x, y] = [Math.sin(degrees * Math.PI / 180), -Math.cos(degrees * Math.PI / 180)];
  const reach = Math.min(BUS_SIZE[0] / 2 / Math.abs(x), BUS_SIZE[1] / 2 / Math.abs(y)) + 9;
  return `transform:translate(${(x * reach).toFixed(1)}px,${(y * reach).toFixed(1)}px) rotate(${degrees}deg)`;
}

/** 런던시 경계(OpenStreetMap relation 7485368). 바깥을 덮고 경계선을 그려 시내를 도드라지게 합니다. */
function drawBoundary(map) {
  const pane = map.createPane('city'); // 배경 지도 위, 노선·정류장·버스 아래
  pane.style.zIndex = 300;
  pane.style.pointerEvents = 'none';
  const renderer = L.svg({ pane: 'city', padding: 0.5 });
  const options = { renderer, pane: 'city', interactive: false, smoothFactor: 0.5 };
  const world = [[-85, -180], [-85, 180], [85, 180], [85, -180]];
  const zones = drawZones(map, options);
  L.polygon([world, boundary], { ...options, stroke: false, className: 'city-outside', fillOpacity: 1 }).addTo(map);
  L.polygon(boundary, { ...options, fill: false, weight: 7, className: 'city-glow' }).addTo(map);
  L.polygon(boundary, { ...options, fill: false, weight: 3, className: 'city-line' }).addTo(map);
  return zones;
}

export function createMap(element, { onStop, onRoute, churchPopup }) {
  const map = L.map(element, { zoomControl: false, maxZoom: 19 }).setView(LONDON, 14);
  L.control.zoom({ position: 'topright' }).addTo(map);
  const basemap = addBasemap(map, document.documentElement.dataset.theme === 'dark');
  const touch = matchMedia('(pointer: coarse)').matches;
  const renderer = L.canvas({ tolerance: touch ? 14 : 8 });
  const zones = drawBoundary(map);
  const pathLayer = L.layerGroup().addTo(map);
  const stopLayer = L.layerGroup().addTo(map);
  const busLayer = L.layerGroup().addTo(map);
  const focusLayer = L.layerGroup().addTo(map);
  const churchName = () => esc(t('church'));
  const church = L.marker([CHURCH.lat, CHURCH.lon], { icon: churchIcon(), zIndexOffset: 400, alt: CHURCH.address })
    .bindTooltip(churchName, { permanent: true, direction: 'bottom', offset: [0, 2], className: 'church-label' })
    .bindPopup(churchPopup, { minWidth: 220, maxWidth: 280, className: 'stop-popup', autoPanPaddingTopLeft: [10, 20] })
    .addTo(map);
  // 지도가 작으면 팝업 안에서 스크롤합니다.
  const fitChurchPopup = () => Object.assign(church.getPopup().options, { maxHeight: Math.max(140, element.clientHeight - 80), maxWidth: Math.min(280, element.clientWidth - 70) });
  fitChurchPopup();
  map.on('resize', fitChurchPopup);
  const adaptToZoom = () => {
    const far = map.getZoom() <= FAR_ZOOM;
    element.classList.toggle('is-far', far);
    church.setZIndexOffset(far ? 2000 : 400);
  };
  map.on('zoomend', adaptToZoom);
  const buses = new Map();
  let stops = [];
  let routeStops = null;
  let selected = null;
  let following = null;
  let zooming = false;
  let lastFrame = 0;
  let serverNow = () => Date.now() / 1000;
  const stillness = matchMedia('(prefers-reduced-motion: reduce)');
  const stopPopup = L.popup({ minWidth: 220, maxWidth: 280, className: 'stop-popup', autoPanPaddingTopLeft: [10, 50] });

  function drawStops() {
    stopLayer.clearLayers();
    if (!routeStops && map.getZoom() < STOP_ZOOM) return;
    const bounds = map.getBounds().pad(0.2);
    const style = { ...stopStyle(map.getZoom()), dark: document.documentElement.dataset.theme === 'dark' };
    // 북쪽부터 그려야 남쪽 표지판이 앞에 서 보입니다.
    const visible = (routeStops || stops).filter((s) => bounds.contains([s.lat, s.lon])).sort((a, b) => b.lat - a.lat);
    for (const stop of visible) {
      const marker = new StopMarker([stop.lat, stop.lon], { renderer, ...style, hidden: stop.id === selected })
        .on('click', () => onStop(stop)).addTo(stopLayer);
      if (!touch) marker.bindTooltip(esc(stop.name));
    }
  }
  map.on('moveend', drawStops);
  // 작은 화면에서는 팝업이 열린 동안 지도 위 버튼을 숨깁니다(styles.css).
  map.on('popupopen', () => element.parentElement.classList.add('has-popup'));
  map.on('popupclose', () => element.parentElement.classList.remove('has-popup'));
  map.attributionControl.setPrefix(false);
  map.on('zoomstart', () => { zooming = true; });
  map.on('zoomend', () => { zooming = false; });
  map.on('dragstart', () => { following = null; });

  /** 추정 위치에 놓습니다. shift는 직전 화면 위치와의 차이로, 점점 줄어 0이 됩니다. */
  function place(bus) {
    const { point, heading } = predict(bus.motion, serverNow());
    const left = bus.shift ? Math.max(0, 1 - (performance.now() - bus.shiftAt) / CORRECT_MS) : 0;
    if (!left) bus.shift = null;
    const spot = left ? point.map((v, i) => v + bus.shift[i] * left * left) : point;
    if (bus.spot?.[0] !== spot[0] || bus.spot?.[1] !== spot[1]) bus.marker.setLatLng(spot);
    bus.spot = spot;
    if (bus.heading !== heading) bus.marker.getElement()?.querySelector('svg')?.setAttribute('style', headingStyle(heading));
    bus.heading = heading;
  }

  function glide(time) {
    requestAnimationFrame(glide);
    if (zooming || stillness.matches || time - lastFrame < FRAME_MS) return;
    lastFrame = time;
    for (const [id, bus] of buses) {
      place(bus);
      if (id === following) map.panTo(bus.marker.getLatLng(), { animate: false });
    }
  }
  requestAnimationFrame(glide);

  /** 팝업이 표지판을 가리지 않도록 표지판 높이만큼 띄웁니다. */
  function signHeight(stop) {
    const { sign, pole } = stopStyle(map.getZoom());
    return stop.id === selected ? 46 : pole ? sign + pole : sign / 2;
  }

  function moveBus(bus, motion) {
    bus.motion = motion;
    const { point } = predict(motion, serverNow());
    const smooth = !stillness.matches && bus.spot && distance(bus.spot, point) < JUMP_METERS;
    bus.shift = smooth ? bus.spot.map((v, i) => v - point[i]) : null;
    bus.shiftAt = performance.now();
  }
  element.addEventListener('click', (event) => {
    const route = event.target.closest('[data-map-route]')?.dataset.mapRoute;
    if (route) onRoute(route);
  });
  new ResizeObserver(() => map.invalidateSize()).observe(element);

  return {
    setDark(dark) { basemap.setDark(dark); drawStops(); },
    getPosition: () => ({ center: map.getCenter(), zoom: map.getZoom() }),
    setPosition({ center, zoom }) { map.setView(center, zoom, { animate: false }); },
    relabel() { zones.relabel(); church.setTooltipContent(churchName); },
    showChurch() {
      following = null;
      map.setView([CHURCH.lat, CHURCH.lon], 16, { animate: false });
      church.openPopup();
    },
    resize() { map.invalidateSize({ animate: false }); },
    setStops(list) { stops = list; drawStops(); },
    /** patterns는 노선별 경로, clock은 서버 기준 현재 시각(초)을 주는 함수입니다. */
    setBuses(list, colors, patterns, clock) {
      serverNow = clock;
      const seen = new Set();
      for (const bus of list) {
        seen.add(bus.id);
        const color = colors.get(bus.route) || '#123a63';
        const html = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2 18 17 10 13 2 17Z"/></svg><b style="background:${color};color:${inkOn(color)}">${esc(routeName(bus.route))}</b>`;
        const icon = () => L.divIcon({ className: 'bus', iconSize: BUS_SIZE, popupAnchor: [0, -20], html });
        const popup = `<strong>${esc(t('routeShort', routeName(bus.route)))}</strong> ${esc(bus.headsign)}<br>${esc([delayText(bus.delay), t('vehicle', bus.label)].filter(Boolean).join(' · '))}<br><small>${t('estimated')}</small><br><button type="button" data-map-route="${esc(bus.route)}">${t('viewRoute')}</button>`;
        const title = t('busTitle', routeName(bus.route));
        const known = buses.get(bus.id);
        if (!known) {
          const motion = track(bus, patterns.get(bus.route));
          const marker = L.marker(motion.point, { icon: icon(), title, zIndexOffset: 500 }).bindPopup(popup).addTo(busLayer);
          // 열린 뒤에도 autoPan이 켜져 있으면 버스가 움직일 때마다 지도를 끌고 가 사용자가 지도를 옮길 수 없습니다.
          marker.on('popupopen', ({ popup: opened }) => { opened.options.autoPan = false; });
          marker.on('popupclose', ({ popup: closed }) => { closed.options.autoPan = true; following = null; });
          const added = { marker, motion, html, popup, title, label: bus.label };
          buses.set(bus.id, added);
          place(added);
          continue;
        }
        if (known.html !== html) { known.marker.setIcon(icon()); known.heading = null; }
        if (known.title !== title) known.marker.getElement().title = title;
        if (known.popup !== popup) known.marker.setPopupContent(popup);
        // 경로를 늦게 받은 버스는 같은 위치라도 다시 계산합니다.
        if (known.motion.time !== bus.time || (!known.motion.path && patterns.has(bus.route))) moveBus(known, track(bus, patterns.get(bus.route), known.motion));
        Object.assign(known, { html, popup, title, label: bus.label });
        if (stillness.matches) place(known);
      }
      for (const [id, { marker }] of buses) if (!seen.has(id)) { marker.remove(); buses.delete(id); }
    },
    hasBus: (label) => [...buses.values()].some((b) => b.label === label),
    followBus(label) {
      const found = [...buses].find(([, b]) => b.label === label);
      if (!found) return;
      const [id, { marker }] = found;
      marker.openPopup();
      map.setView(marker.getLatLng(), Math.max(map.getZoom(), 16), { animate: false });
      following = id;
    },
    openStopPopup(stop, html) {
      following = null;
      Object.assign(stopPopup.options, { autoPan: true, offset: [0, 7 - signHeight(stop)], maxWidth: Math.min(280, element.clientWidth - 70), maxHeight: Math.max(140, element.clientHeight - 90) });
      stopPopup.setLatLng([stop.lat, stop.lon]).setContent(html).openOn(map);
    },
    updateStopPopup(html) {
      if (!stopPopup.isOpen()) return;
      stopPopup.setContent(html);
      stopPopup.options.autoPan = false; // 첫 내용만 화면에 맞추고, 이후 갱신은 지도를 움직이지 않습니다.
    },
    isStopPopupOpen: () => stopPopup.isOpen(),
    showStop(stop) {
      focusLayer.clearLayers();
      L.marker([stop.lat, stop.lon], { icon: selectedStopIcon(), interactive: false, keyboard: false }).addTo(focusLayer);
      selected = stop.id;
      map.setView([stop.lat, stop.lon], 16);
      drawStops();
    },
    showRoute(path, color, list) {
      routeStops = list;
      L.polyline(path, { color: '#123a63', weight: 8, opacity: 0.55 }).addTo(pathLayer);
      const line = L.polyline(path, { color, weight: 5 }).addTo(pathLayer);
      if (path.length) map.fitBounds(line.getBounds(), { padding: [24, 24] });
      drawStops();
    },
    showMe(position) {
      focusLayer.clearLayers();
      L.circleMarker(position, { interactive: false, radius: 8, weight: 3, color: '#fff', fillColor: '#2563a6', fillOpacity: 1 }).addTo(focusLayer);
      map.setView(position, 16);
    },
    clear() { following = null; selected = null; map.closePopup(); routeStops = null; pathLayer.clearLayers(); focusLayer.clearLayers(); drawStops(); },
  };
}
