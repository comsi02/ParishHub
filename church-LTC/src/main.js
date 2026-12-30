import './styles.css';
import { getAlerts, getArrivals, getBoard, getMeta, getRoute, getRoutes, getStops, getVehicles } from './api.js';
import { CHURCH } from './church.js';
import { esc, inkOn, routeName } from './format.js';
import { getLang, setLang, t } from './i18n.js';
import { createMap } from './map.js';
import { delayText, distance, searchStops, upcoming } from './schedule.js';
import { ZONES_PAGE } from './page.js';
import { createSheet } from './sheet.js';
import { formatClock, formatDate, serviceDate } from './time.js';

const REFRESH_MS = 20_000;
const BUS_REFRESH_MS = 10_000;
const STALE_SECONDS = 180;
/** 지도에서 동시에 볼 수 있는 노선 수 */
const MAX_ROUTES = 5;
const $ = (selector) => document.querySelector(selector);
const view = $('#view');
const now = () => Math.floor(Date.now() / 1000);

const state = { stops: [], byId: new Map(), colors: new Map(), meta: null, alerts: null, route: null, visit: 0, refresh: null, popup: null, buses: null, picked: [], tracked: null, lineRequest: 0, busRequest: 0, findNearby: false };
const map = createMap($('#map'), {
  onStop: openStopPopup,
  churchPopup: placePopup({ ...CHURCH, title: () => t('churchFull'), site: 'churchSite', count: 2 }),
  schoolPopup: (school) => placePopup({ ...school, title: () => school.name, site: 'schoolSite', count: 3 }),
  onRoute: (id) => { location.hash = `#/route/${id}`; },
});

const sheet = createSheet({ main: $('main'), handle: $('#sheetHandle'), toggle: $('#panelToggle'), close: $('#panelClose'), onResize: () => map.resize() });

/** 구역 지도에서는 지도 표시 설정을 읽지도 저장하지도 않아, 주소가 늘 같은 모습으로 열립니다. */
const FIXED = ZONES_PAGE ? { zones: true, buses: false, routes: [], lang: 'ko' } : {};

/* ---------- 저장 (비공개 모드 등에서 막혀도 화면은 동작) ---------- */
function load(key, fallback) {
  if (key in FIXED) return FIXED[key];
  try { return JSON.parse(localStorage.getItem(`church-ltc-${key}`)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  if (key in FIXED) return;
  try { localStorage.setItem(`church-ltc-${key}`, JSON.stringify(value)); } catch { /* 저장 불가 */ }
}
const favorites = () => load('favorites', []).filter((id) => state.byId.has(id));

/* ---------- 조각 ---------- */
function badge(id, tag = 'span') {
  const color = state.colors.get(id) || '#123a63';
  const link = tag === 'a' ? ` href="#/route/${esc(id)}" aria-label="${esc(t('route', routeName(id)))}"` : '';
  return `<${tag} class="badge"${link} style="background:${color};color:${inkOn(color)}">${esc(routeName(id))}</${tag}>`;
}
function stopRow(stop, note = '') {
  return `<li><a class="row" href="#/stop/${esc(stop.id)}"><span class="row-main"><strong lang="en">${esc(stop.name)}</strong>
    <small>${esc(t('stopCode', stop.code))}${note ? ` · ${esc(note)}` : ''}</small></span><span class="badges">${stop.routes.map((r) => badge(r)).join('')}</span></a></li>`;
}
const activeAlerts = () => (state.alerts || []).filter((a) => !a.periods.length || a.periods.some(([s, e]) => s <= now() && (!e || e >= now())));
const alertTitle = (title) => ({ DETOUR: t('detour'), 'STOP CLOSURE': t('stopClosure') })[title.toUpperCase()] || title;
function alertCard(alert) {
  return `<details class="alert"><summary><span class="alert-kind">${esc(alertTitle(alert.title))}</span><span class="badges">${alert.routes.map((r) => badge(r)).join('')}</span>
    <span class="alert-line" lang="en">${esc(alert.body.split('\n').find((l) => l && !/^the following/i.test(l)) || '')}</span></summary><p lang="en">${esc(alert.body)}</p></details>`;
}
const failure = (message) => `<p class="note error" role="alert">${esc(message)} <button type="button" data-action="retry">${t('retry')}</button></p>`;

/* ---------- 화면 ---------- */
function showHome() {
  const favs = favorites();
  view.innerHTML = `<h1 class="sr-only">${t('homeHeading')}</h1>
    <label class="search"><span class="sr-only">${t('searchLabel')}</span><input id="search" type="search" autocomplete="off" placeholder="${t('searchPlaceholder')}" /></label>
    <button class="primary" type="button" data-action="nearby">${t('nearby')}</button>
    <div id="results" aria-live="polite">${favs.length
      ? `<h2>${t('favorites')}</h2><ul class="list">${favs.map((id) => stopRow(state.byId.get(id))).join('')}</ul>`
      : `<p class="note">${t('homeHint')}</p>`}</div>`;
  const initial = $('#results').innerHTML;
  $('#search').addEventListener('focus', sheet.expandList); // 자판이 올라와도 결과가 보이게
  $('#search').addEventListener('input', (event) => {
    delete $('#results').dataset.nearby;
    const query = event.target.value.trim();
    const found = searchStops(state.stops, query);
    $('#results').innerHTML = !query ? initial : found.length
      ? `<ul class="list">${found.map((s) => stopRow(s)).join('')}</ul>`
      : `<p class="note">${t('searchEmpty')}</p>`;
  });
}

const nearestStops = (from, count) => state.stops.map((s) => ({ s, d: distance(from, [s.lat, s.lon]) })).sort((a, b) => a.d - b.d).slice(0, count);
const distanceText = (d) => (d < 1000 ? `${Math.round(d / 10) * 10}m` : `${(d / 1000).toFixed(1)}km`);

function findNearby() {
  const visit = state.visit;
  const results = $('#results');
  if (!navigator.geolocation) { results.innerHTML = `<p class="note error">${t('geoUnsupported')}</p>`; return; }
  results.dataset.nearby = 'true';
  results.innerHTML = `<p class="note">${t('geoLoading')}</p>`;
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    if (visit !== state.visit) return;
    const me = [coords.latitude, coords.longitude];
    const near = nearestStops(me, 10);
    if (near[0].d > 20_000) { results.innerHTML = `<p class="note">${t('geoFar')}</p>`; return; }
    sheet.revealMap();
    map.showMe(me);
    results.innerHTML = `<h2>${t('nearbyHeading')}</h2><ul class="list">${near.map(({ s, d }) => stopRow(s, distanceText(d))).join('')}</ul>`;
  }, (error) => {
    if (visit !== state.visit) return;
    results.innerHTML = `<p class="note error">${t(error.code === 1 ? 'geoDenied' : 'geoFailed')}</p>`;
  }, { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 });
}

function showStop(id) {
  const stop = state.byId.get(id);
  if (!stop) { view.innerHTML = `<p class="note error">${t('stopMissing')} <a href="#/">${t('findStop')}</a></p>`; return; }
  const visit = state.visit;
  const isFavorite = favorites().includes(id);
  map.showStop(stop);
  view.innerHTML = `<header class="view-head"><div><h1 lang="en">${esc(stop.name)}</h1><p>${esc(t('stopCode', stop.code))}</p></div>
      <button class="star" type="button" data-action="favorite" data-id="${esc(id)}" aria-pressed="${isFavorite}" aria-label="${t('favorites')}">${isFavorite ? '★' : '☆'}</button></header>
    <div class="badges">${stop.routes.map((r) => badge(r, 'a')).join('')}</div>
    <div id="stopAlerts"></div><p id="freshness" class="freshness"></p>
    <div id="arrivals"><p class="note">${t('arrivalsLoading')}</p></div>`;

  state.refresh = async () => {
    const found = await loadArrivals(id);
    if (visit !== state.visit) return;
    if (!found) { $('#arrivals').innerHTML = failure(t('arrivalsFailed')); return; }
    $('#freshness').className = `freshness ${found.live ? 'ok' : 'warn'}`;
    $('#freshness').textContent = freshnessText(found.live);
    $('#arrivals').innerHTML = arrivalsHtml(found.items);
    syncBusButtons();
    const related = activeAlerts().filter((a) => a.stops.includes(id));
    $('#stopAlerts').innerHTML = related.map(alertCard).join('');
  };
}

/** 시간표와 실시간을 합친 도착 목록. 둘 다 실패하면 null입니다. */
async function loadArrivals(id, route = null) {
  const [board, realtime] = await Promise.allSettled([getBoard(id), getArrivals(id)]);
  if (board.status === 'rejected' && realtime.status === 'rejected') return null;
  let live = realtime.value ?? null;
  // 오래된 예측은 틀린 안내가 되므로 시간표로 되돌립니다.
  if (live && now() - live.timestamp > STALE_SECONDS) live = null;
  const items = upcoming({ board: board.value || { headsigns: [], services: {} }, meta: state.meta, realtime: live, now: now(), limit: route ? Infinity : 20 });
  return { live, items: route ? items.filter((i) => i.route === route) : items };
}
const freshnessText = (live) => (live ? t('liveAsOf', formatClock(live.timestamp)) : t('liveStale'));

/* ---------- 성당 ---------- */
function placePopup({ title, address, url, site, count }) {
  return ({ lat, lng }) => {
    const near = nearestStops([lat, lng], count);
    return `<strong class="popup-title">${esc(title())}</strong><small>${esc(address)}</small>
    <h2>${t('nearestStops')}</h2><ul class="list">${near.map(({ s, d }) => stopRow(s, distanceText(d))).join('')}</ul>
    <a href="${url}" target="_blank" rel="noreferrer">${esc(t(site))} ↗</a>`;
  };
}

/* ---------- 지도에서 누른 정류장 ---------- */
function openStopPopup(stop) {
  // 노선을 보던 중이면 그 노선의 도착만 보여주고, 화면은 그대로 둡니다.
  sheet.revealMap();
  state.popup = { stop, route: state.route };
  map.openStopPopup(stop, popupHtml(state.popup, `<p class="note">${t('loading')}</p>`));
  refreshStopPopup();
}
function popupHtml({ stop, route }, body) {
  return `<strong class="popup-title" lang="en">${esc(stop.name)}</strong><small>${esc(t('stopCode', stop.code))}${route ? ` · ${esc(t('onlyRoute', routeName(route)))}` : ''}</small>${body}<a href="#/stop/${esc(stop.id)}">${t('allArrivals')}</a>`;
}
async function refreshStopPopup() {
  const popup = state.popup;
  if (!popup || !map.isStopPopupOpen()) return;
  const found = await loadArrivals(popup.stop.id, popup.route);
  if (popup !== state.popup) return;
  map.updateStopPopup(popupHtml(popup, found
    ? `${arrivalsHtml(found.items.slice(0, 3))}<p class="freshness ${found.live ? 'ok' : 'warn'}">${esc(freshnessText(found.live))}</p>`
    : `<p class="note error">${t('arrivalsRetrying')}</p>`));
  syncBusButtons();
}
/** 위치를 보내지 않는 버스에는 '버스 위치' 버튼을 숨깁니다. */
function syncBusButtons() {
  document.querySelectorAll('[data-bus]').forEach((b) => { b.hidden = !state.buses?.some((bus) => bus.label === b.dataset.bus); });
}

function arrivalsHtml(items) {
  if (!items.length) return `<p class="note">${t('arrivalsEmpty')}</p>`;
  const today = serviceDate(now());
  return `<ul class="list arrivals">${items.map((item) => {
    const minutes = Math.floor((item.time - now()) / 60);
    const off = item.status === 'canceled' || item.status === 'skipped';
    const big = off ? t(item.status) : minutes < 1 ? t('due') : minutes < 60 ? t('minutes', minutes) : formatClock(item.time);
    const detail = [
      minutes >= 60 && serviceDate(item.time) !== today && t('tomorrow'),
      minutes < 60 && formatClock(item.time),
      item.live ? delayText(item.scheduled && item.time - item.scheduled) || t('live') : !off && t('scheduled'),
    ].filter(Boolean).join(' · ');
    return `<li class="row ${item.live ? 'is-live' : ''} ${off ? 'is-off' : ''}">${badge(item.route, 'a')}<span class="row-main"><strong lang="en">${esc(item.headsign || `Route ${routeName(item.route)}`)}</strong><small>${esc(detail)}</small>${item.bus ? `<button class="locate" type="button" data-bus="${esc(item.bus)}" hidden>${t('locateBus')}</button>` : ''}</span><span class="eta">${esc(big)}</span></li>`;
  }).join('')}</ul>`;
}

function showRoutes() {
  view.innerHTML = `<h1>${t('routesHeading')}</h1><p class="note">${t('pickHelp', MAX_ROUTES)}</p>
    <div class="picked-head"><strong id="pickedCount" aria-live="polite"></strong><button type="button" data-action="clear-routes">${t('clearPicked')}</button></div>
    <ul class="route-grid">${[...state.colors.keys()].map((id) => `<li>${pickButton(id)}</li>`).join('')}</ul>
    <ul class="list" id="picked"></ul>`;
  showPicked();
}

/* ---------- 여러 노선 골라 보기 ---------- */
function pickButton(id) {
  const color = state.colors.get(id);
  return `<button class="badge" type="button" data-pick="${esc(id)}" aria-label="${esc(t('route', routeName(id)))}" style="background:${color};color:${inkOn(color)}">${esc(routeName(id))}</button>`;
}
/** 고른 노선을 목록, 지도 위 해제 버튼, 노선 선에 반영합니다. 노선 상세 화면에서는 그 노선만 보여줍니다. */
function showPicked({ fit = false } = {}) {
  const { picked } = state;
  const full = picked.length >= MAX_ROUTES;
  const clear = $('#clearRoutes');
  clear.hidden = !picked.length || Boolean(state.route);
  clear.innerHTML = `${picked.map((id) => badge(id)).join('')}<span aria-hidden="true">✕</span>`;
  for (const button of document.querySelectorAll('[data-pick]')) {
    const on = picked.includes(button.dataset.pick);
    button.setAttribute('aria-pressed', on);
    button.setAttribute('aria-disabled', full && !on);
  }
  // 고를 때 번호판이 밀리지 않도록 개수는 위에 고정하고, 상세 링크는 아래에 둡니다.
  if ($('#picked')) {
    $('#pickedCount').textContent = t('pickedCount', picked.length, MAX_ROUTES);
    $('[data-action="clear-routes"]').disabled = !picked.length;
    $('#picked').innerHTML = picked.map((id) => `<li><a class="row" href="#/route/${esc(id)}">${badge(id)}<span class="row-main">${t('routeDetail')}</span><span aria-hidden="true">›</span></a></li>`).join('');
  }
  drawPicked(fit);
}
async function drawPicked(fit) {
  const ids = state.route ? [] : state.picked;
  const request = ++state.lineRequest;
  const found = await Promise.allSettled(ids.map(getRoute));
  if (request !== state.lineRequest) return;
  // 오가는 방향마다 가장 자주 다니는 경로를 하나씩 그립니다. 못 받은 노선은 버스만 보입니다.
  map.showLines(found.flatMap(({ value = [] }, i) => [0, 1]
    .map((direction) => value.find((d) => d.direction === direction)?.path).filter(Boolean)
    .map((path) => ({ path, color: state.colors.get(ids[i]) }))), fit);
}
function setPicked(ids, options) {
  state.picked = ids;
  state.tracked = null;
  save('routes', ids);
  showPicked(options);
  renderBuses();
}
function pick(id) {
  const { picked } = state;
  if (picked.includes(id)) setPicked(picked.filter((r) => r !== id));
  else if (picked.length < MAX_ROUTES) {
    setPicked([...picked, id], { fit: true });
    showBuses(true);
  }
}

async function showRoute(id) {
  if (!state.colors.has(id)) { view.innerHTML = `<p class="note error">${t('routeMissing')} <a href="#/routes">${t('routeList')}</a></p>`; return; }
  const visit = state.visit;
  state.route = id;
  view.innerHTML = `<header class="view-head"><h1>${badge(id)} ${esc(t('route', routeName(id)))}</h1></header><p class="note">${t('routeLoading')}</p>`;
  let directions;
  try { directions = await getRoute(id); } catch {
    if (visit === state.visit) view.innerHTML = failure(t('routeFailed'));
    return;
  }
  if (visit !== state.visit) return;
  const related = activeAlerts().filter((a) => a.routes.includes(id));
  view.innerHTML = `<header class="view-head"><h1>${badge(id)} ${esc(t('route', routeName(id)))}</h1></header>
    <label class="field">${t('direction')}<select id="direction">${directions.map((d, i) => `<option value="${i}">${esc(d.headsign || t('noHeadsign'))}</option>`).join('')}</select></label>
    ${related.length ? `<h2>${t('alertsHeading')}</h2>${related.map(alertCard).join('')}` : ''}
    <h2>${t('stopsHeading')}</h2><ol class="list" id="routeStops"></ol>`;
  const draw = () => {
    const chosen = directions[$('#direction').value];
    const stops = chosen.stops.map((s) => state.byId.get(s)).filter(Boolean);
    $('#routeStops').innerHTML = stops.map((s) => stopRow(s)).join('');
    map.clear();
    map.showRoute(chosen.path, state.colors.get(id), stops);
  };
  $('#direction').addEventListener('change', draw);
  draw();
  refreshBuses();
}

function showAlerts() {
  const visit = state.visit;
  view.innerHTML = `<h1>${t('alertsHeading')}</h1><p class="note">${t('alertsLoading')}</p>`;
  state.refresh = async () => {
    if (visit !== state.visit) return;
    if (!state.alerts) await loadAlerts();
    if (visit !== state.visit || view.querySelector('details[open]')) return;
    const list = activeAlerts();
    view.innerHTML = `<h1>${t('alertsHeading')}</h1>${!state.alerts ? failure(t('alertsFailed'))
      : list.length ? `${t('alertsNote') && `<p class="note">${t('alertsNote')}</p>`}${list.map(alertCard).join('')}` : `<p class="note">${t('alertsEmpty')}</p>`}`;
  };
}

/* ---------- 갱신 ---------- */
async function loadAlerts() {
  try { state.alerts = (await getAlerts()).alerts; } catch { /* 이전 공지를 유지 */ }
}
async function refreshBuses() {
  // 홈페이지 방문자마다 보이지 않는 버스를 계속 받지 않게 합니다.
  if (ZONES_PAGE && !busesOn()) return;
  const request = ++state.busRequest;
  let buses = null;
  try {
    const data = await getVehicles();
    buses = data.vehicles.filter((b) => now() - b.time < STALE_SECONDS);
  } catch { /* 아래에서 비웁니다: 멈춘 위치를 현재 위치처럼 보이지 않게 합니다. */ }
  if (request !== state.busRequest) return; // 늦게 도착한 이전 응답
  state.buses = buses;
  renderBuses();
}
/** 노선 상세 화면이면 그 노선, 아니면 고른 노선만 보여줍니다. '버스 위치'로 찾은 버스는 항상 보여줍니다. */
function renderBuses() {
  const { buses, picked, tracked } = state;
  const only = state.route ? [state.route] : picked;
  const shown = (buses || []).filter((b) => !only.length || only.includes(b.route) || b.label === tracked);
  map.setBuses(shown, state.colors);
  syncBusButtons();
  const route = state.route && routeName(state.route);
  state.status = () => {
    if (!buses) return t('busesFailed');
    if (!state.route && picked.length) return t('busesPicked', shown.filter((b) => picked.includes(b.route)).length);
    return shown.length ? t('busesRunning', shown.length, route) : t('busesNone', route);
  };
  showStatus();
}
const busesOn = () => $('#buses').getAttribute('aria-pressed') === 'true';
function showStatus() {
  $('#mapStatus').textContent = busesOn() ? state.status?.() ?? '' : ZONES_PAGE ? '' : t('busesHidden');
}

/** relayout이 false면 지도와 목록의 비율, 스크롤을 그대로 둡니다. */
async function navigate({ relayout = true } = {}) {
  state.visit += 1;
  state.refresh = null;
  state.route = null;
  state.tracked = null;
  state.popup = null;
  map.clear();
  if (relayout) sheet.revealList();
  const [, page = '', id = ''] = location.hash.split('/');
  document.querySelectorAll('nav a').forEach((a) => {
    const active = a.dataset.pages.split(' ').includes(page);
    if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  if (relayout && (page === 'stop' || page === 'route')) sheet.revealMap();
  const shown = ({ stop: () => showStop(id), routes: showRoutes, route: () => showRoute(id), alerts: showAlerts }[page] || showHome)();
  if (page !== 'routes') showPicked(); // 노선 목록은 그릴 때 이미 반영했습니다.
  if (relayout) $('.panel').scrollTop = 0;
  state.refresh?.();
  refreshBuses();
  if (state.findNearby && $('#results')) findNearby();
  state.findNearby = false;
  await shown;
}

/* ---------- 언어 ---------- */
function applyLanguage() {
  const root = document.documentElement;
  root.lang = getLang();
  document.title = t(ZONES_PAGE ? 'zonesBrand' : 'title');
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-label]').forEach((e) => { e.setAttribute('aria-label', t(e.dataset.i18nLabel)); });
  const other = getLang() === 'ko' ? 'en' : 'ko';
  $('#language').textContent = other.toUpperCase();
  $('#language').lang = other;
  sheet.relabel();
  map.relabel();
  if (state.meta && serviceDate(now()) > state.meta.end) {
    $('#notice').hidden = false;
    $('#notice').textContent = t('scheduleExpired', formatDate(state.meta.end));
  }
}
/** 보던 화면을 새 언어로 다시 그리되 검색어, 방면, 지도 위치, 열린 팝업은 되돌립니다. */
async function switchLanguage() {
  setLang(getLang() === 'ko' ? 'en' : 'ko');
  save('lang', getLang());
  applyLanguage();
  if (!state.meta) return;
  const query = $('#search')?.value;
  const direction = $('#direction')?.value;
  const nearby = $('#results')?.dataset.nearby;
  const popup = map.isStopPopupOpen() ? state.popup : null;
  const position = map.getPosition();
  const visit = state.visit + 1;
  state.findNearby = Boolean(nearby);
  await navigate({ relayout: false });
  if (visit !== state.visit) return;
  if (query) { $('#search').value = query; $('#search').dispatchEvent(new Event('input')); }
  if (direction && $('#direction')) { $('#direction').value = direction; $('#direction').dispatchEvent(new Event('change')); }
  map.setPosition(position);
  if (popup) openStopPopup(popup.stop);
}
$('#language').addEventListener('click', switchLanguage);

view.addEventListener('click', (event) => {
  const route = event.target.closest('[data-pick]')?.dataset.pick;
  if (route) { pick(route); return; }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'nearby') findNearby();
  if (button.dataset.action === 'retry') navigate();
  if (button.dataset.action === 'clear-routes') setPicked([]);
  if (button.dataset.action === 'favorite') {
    const { id } = button.dataset;
    const add = !favorites().includes(id);
    save('favorites', add ? [...favorites(), id] : favorites().filter((f) => f !== id));
    button.textContent = add ? '★' : '☆';
    button.setAttribute('aria-pressed', add);
  }
});
document.addEventListener('click', (event) => {
  const bus = event.target.closest('[data-bus]')?.dataset.bus;
  if (!bus) return;
  sheet.revealMap();
  showBuses(true);
  state.tracked = bus;
  renderBuses();
  map.followBus(bus);
});
// 이미 열린 메뉴를 다시 눌러도(주소가 그대로라도) 숨긴 창이 열리게 합니다.
$('nav').addEventListener('click', (event) => { if (event.target.closest('a')) sheet.revealList(); });
/** 지도 표시를 켜고 끄는 버튼. 선택은 기기에 저장합니다. */
function mapToggle(name, apply) {
  const button = $(`#${name}`);
  const set = (on) => {
    button.setAttribute('aria-pressed', on);
    save(name, on);
    apply(on);
  };
  button.addEventListener('click', () => set(button.getAttribute('aria-pressed') !== 'true'));
  set(load(name, true));
  return set;
}
mapToggle('zones', (on) => map.showZones(on));
const showBuses = mapToggle('buses', (on) => {
  map.showBuses(on);
  showStatus();
  if (on && ZONES_PAGE) refreshBuses();
});
$('#clearRoutes').addEventListener('click', () => setPicked([]));
$('#showChurch').addEventListener('click', () => {
  sheet.revealMap();
  map.showChurch();
});
$('#locate').addEventListener('click', () => {
  if (!state.meta) return;
  sheet.revealList();
  if ($('#results')) { findNearby(); return; }
  state.findNearby = true; // 첫 화면으로 옮긴 뒤 navigate()가 이어서 찾습니다.
  location.hash = '#/';
});
const isDark = () => document.documentElement.dataset.theme === 'dark';
$('#theme').setAttribute('aria-pressed', isDark());
$('#theme').addEventListener('click', () => {
  document.documentElement.dataset.theme = isDark() ? '' : 'dark';
  save('theme', document.documentElement.dataset.theme);
  map.setDark(isDark());
  $('#theme').setAttribute('aria-pressed', isDark());
});

async function start() {
  if (ZONES_PAGE) {
    $('.brand').dataset.i18n = 'zonesBrand';
    sheet.hideList();
    map.fitZones();
  }
  applyLanguage();
  try {
    const [stops, routes, meta] = await Promise.all([getStops(), getRoutes(), getMeta()]);
    state.stops = stops;
    state.byId = new Map(stops.map((s) => [s.id, s]));
    state.colors = new Map(routes.map((r) => [r.id, r.color]));
    state.picked = load('routes', []).filter((id) => state.colors.has(id)).slice(0, MAX_ROUTES);
    state.meta = meta;
  } catch {
    view.innerHTML = '<p class="note error" role="alert" data-i18n="scheduleFailed"></p>';
    applyLanguage();
    return;
  }
  applyLanguage();
  map.setStops(state.stops);
  window.addEventListener('hashchange', () => navigate());
  navigate({ relayout: !ZONES_PAGE || location.hash.length > 2 });
  loadAlerts().then(() => state.refresh?.());
  const refreshArrivals = () => { if (!document.hidden) { state.refresh?.(); refreshStopPopup(); } };
  const refreshMap = () => { if (!document.hidden) refreshBuses(); };
  setInterval(refreshArrivals, REFRESH_MS);
  setInterval(refreshMap, BUS_REFRESH_MS);
  setInterval(() => { if (!document.hidden) loadAlerts(); }, 300_000);
  const openedAt = Date.now();
  document.addEventListener('visibilitychange', () => {
    // 오래 열어 둔 화면은 밤사이 바뀐 시간표를 받도록 새로 엽니다.
    if (!document.hidden && navigator.onLine && Date.now() - openedAt > 12 * 3600_000) return location.reload();
    refreshArrivals();
    refreshMap();
  });
}
start();
