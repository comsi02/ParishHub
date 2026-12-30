import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { addBasemap } from './basemap.js';
import boundary from './london-boundary.json';
import stThomas from './st-thomas-boundary.json';
import { CHURCH, churchIcon } from './church.js';
import { esc, inkOn, routeName } from './format.js';
import { t } from './i18n.js';
import { delayText, distance } from './schedule.js';
import { drawZones } from './zones.js';
import { SCHOOLS, schoolIcon } from './schools.js';
import { StopMarker, selectedStopIcon, stopStyle } from './stop-marker.js';

const LONDON = [42.9849, -81.2453];
const STOP_ZOOM = 14;
/** 이 단계까지 축소하면 도시 전체를 보는 것으로 보고 버스를 작게 그립니다. */
const FAR_ZOOM = 12;
/** 새 위치를 받으면 다음 갱신 때까지 이 시간에 걸쳐 옮깁니다. */
const GLIDE_MS = 10_000;
/** 이보다 멀리 떨어지면 이동이 아니라 위치 보정으로 보고 바로 옮깁니다. */
const JUMP_METERS = 1500;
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
  L.polygon([world, boundary, stThomas], { ...options, stroke: false, className: 'city-outside', fillOpacity: 1 }).addTo(map);
  // 구역 표시를 끄면 세인트토마스도 바깥처럼 덮습니다.
  L.polygon(stThomas, { ...options, stroke: false, className: 'city-outside town-cover', fillOpacity: 1 }).addTo(map);
  L.polygon(boundary, { ...options, fill: false, weight: 7, className: 'city-glow' }).addTo(map);
  L.polygon(boundary, { ...options, fill: false, weight: 3, className: 'city-line' }).addTo(map);
  return zones;
}

export function createMap(element, { onStop, onRoute, churchPopup, schoolPopup }) {
  const map = L.map(element, { zoomControl: false, maxZoom: 19 }).setView(LONDON, 14);
  L.control.zoom({ position: 'topright' }).addTo(map);
  const basemap = addBasemap(map, document.documentElement.dataset.theme === 'dark');
  const touch = matchMedia('(pointer: coarse)').matches;
  const renderer = L.canvas({ tolerance: touch ? 14 : 8 });
  const zones = drawBoundary(map);
  const lineLayer = L.layerGroup().addTo(map);
  const pathLayer = L.layerGroup().addTo(map);
  const stopLayer = L.layerGroup().addTo(map);
  const busLayer = L.layerGroup().addTo(map);
  const focusLayer = L.layerGroup().addTo(map);
  /** 정류장·버스와 별도로 늘 보이는 장소. name은 언어가 바뀌면 다시 부릅니다. */
  const addPlace = ({ lat, lon, address }, icon, className, name, popup) => L.marker([lat, lon], { icon, zIndexOffset: 400, alt: address })
    .bindTooltip(name, { permanent: true, direction: 'bottom', offset: [0, 2], className: `place-label ${className}` })
    .bindPopup((marker) => popup(marker.getLatLng()), { className: 'stop-popup', autoPanPaddingTopLeft: [10, 20] })
    .addTo(map);
  const churchName = () => esc(t('church'));
  const schools = SCHOOLS.map((school) => addPlace(school, schoolIcon(), 'school-label', () => esc(school.name), schoolPopup(school)));
  const church = addPlace(CHURCH, churchIcon(), 'church-label', churchName, churchPopup);
  // 지도가 작으면 팝업 안에서 스크롤합니다.
  const fitPlacePopups = () => {
    for (const place of [church, ...schools]) Object.assign(place.getPopup().options, { minWidth: 220, maxHeight: Math.max(140, element.clientHeight - 80), maxWidth: Math.min(280, element.clientWidth - 70) });
  };
  fitPlacePopups();
  map.on('resize', fitPlacePopups);
  const adaptToZoom = () => {
    const far = map.getZoom() <= FAR_ZOOM;
    element.classList.toggle('is-far', far);
    church.setZIndexOffset(far ? 2000 : 400);
    for (const school of schools) school.setZIndexOffset(far ? 1500 : 400);
  };
  map.on('zoomend', adaptToZoom);
  const buses = new Map();
  let stops = [];
  let routeStops = null;
  let selected = null;
  let following = null;
  let zooming = false;
  let lastFrame = 0;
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

  function glide(time) {
    requestAnimationFrame(glide);
    if (zooming || time - lastFrame < FRAME_MS) return;
    lastFrame = time;
    for (const [id, bus] of buses) {
      if (!bus.to) continue;
      const t = Math.min(1, (performance.now() - bus.start) / GLIDE_MS);
      bus.marker.setLatLng([0, 1].map((i) => bus.from[i] + (bus.to[i] - bus.from[i]) * t));
      if (t === 1) bus.to = null;
      if (id === following) map.panTo(bus.marker.getLatLng(), { animate: false });
    }
  }
  requestAnimationFrame(glide);

  /** 팝업이 표지판을 가리지 않도록 표지판 높이만큼 띄웁니다. */
  function signHeight(stop) {
    const { sign, pole } = stopStyle(map.getZoom());
    return stop.id === selected ? 46 : pole ? sign + pole : sign / 2;
  }

  function moveBus(bus, target) {
    const { lat, lng } = bus.marker.getLatLng();
    const from = [lat, lng];
    if (stillness.matches || distance(from, target) > JUMP_METERS) { bus.to = null; bus.marker.setLatLng(target); return; }
    Object.assign(bus, { from, to: target, start: performance.now() });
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
    /** 런던과 세인트토마스의 모든 구역이 보이게 맞춥니다. */
    fitZones() {
      map.invalidateSize({ animate: false });
      map.options.zoomSnap = 0.1; // 한 단계씩만 맞추면 작은 틀에서 지도가 너무 작아집니다.
      map.fitBounds(zones.bounds, { padding: [12, 12], animate: false });
      map.options.zoomSnap = 1;
    },
    showZones(on) { element.classList.toggle('zones-off', !on); },
    showBuses(on) {
      element.classList.toggle('buses-off', !on);
      if (on) return;
      following = null;
      for (const { marker } of buses.values()) marker.closePopup();
    },
    showChurch() {
      following = null;
      map.setView([CHURCH.lat, CHURCH.lon], 16, { animate: false });
      church.openPopup();
    },
    resize() { map.invalidateSize({ animate: false }); },
    setStops(list) { stops = list; drawStops(); },
    setBuses(list, colors) {
      const seen = new Set();
      for (const bus of list) {
        seen.add(bus.id);
        const color = colors.get(bus.route) || '#123a63';
        const html = `<svg viewBox="0 0 20 20" style="${headingStyle(bus.bearing)}" aria-hidden="true"><path d="M10 2 18 17 10 13 2 17Z"/></svg><b style="background:${color};color:${inkOn(color)}">${esc(routeName(bus.route))}</b>`;
        const icon = () => L.divIcon({ className: 'bus', iconSize: BUS_SIZE, popupAnchor: [0, -20], html });
        const popup = `<strong>${esc(t('routeShort', routeName(bus.route)))}</strong> ${esc(bus.headsign)}<br>${esc([delayText(bus.delay), t('vehicle', bus.label)].filter(Boolean).join(' · '))}<br><button type="button" data-map-route="${esc(bus.route)}">${t('viewRoute')}</button>`;
        const title = t('busTitle', routeName(bus.route));
        const position = [bus.lat, bus.lon];
        const known = buses.get(bus.id);
        if (!known) {
          const marker = L.marker(position, { icon: icon(), title, zIndexOffset: 500 }).bindPopup(popup).addTo(busLayer);
          // 열린 뒤에도 autoPan이 켜져 있으면 버스가 움직일 때마다 지도를 끌고 가 사용자가 지도를 옮길 수 없습니다.
          marker.on('popupopen', ({ popup: opened }) => { opened.options.autoPan = false; });
          marker.on('popupclose', ({ popup: closed }) => { closed.options.autoPan = true; following = null; });
          buses.set(bus.id, { marker, html, popup, title, label: bus.label, time: bus.time, to: null });
          continue;
        }
        if (known.html !== html) known.marker.setIcon(icon());
        if (known.title !== title) known.marker.getElement().title = title;
        if (known.popup !== popup) known.marker.setPopupContent(popup);
        if (known.time !== bus.time) moveBus(known, position);
        Object.assign(known, { html, popup, title, label: bus.label, time: bus.time });
      }
      for (const [id, { marker }] of buses) if (!seen.has(id)) { marker.remove(); buses.delete(id); }
    },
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
    /** 골라 보는 노선들의 선. fit이면 모두 보이도록 지도를 맞춥니다. */
    showLines(lines, fit) {
      lineLayer.clearLayers();
      for (const { path } of lines) L.polyline(path, { color: '#123a63', weight: 7, opacity: 0.5, interactive: false }).addTo(lineLayer);
      for (const { path, color } of lines) L.polyline(path, { color, weight: 4, interactive: false }).addTo(lineLayer);
      if (fit && lines.length) { following = null; map.fitBounds(L.latLngBounds(lines.flatMap(({ path }) => path)), { padding: [24, 24] }); }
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
