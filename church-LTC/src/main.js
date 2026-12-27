import './styles.css';
import { getAlerts, getArrivals, getBoard, getMeta, getRoute, getRoutes, getStops, getVehicles } from './api.js';
import { esc, inkOn, routeName } from './format.js';
import { createMap } from './map.js';
import { delayText, distance, searchStops, upcoming } from './schedule.js';
import { createSheet } from './sheet.js';
import { formatClock, formatDate, serviceDate } from './time.js';

const REFRESH_MS = 20_000;
const BUS_REFRESH_MS = 10_000;
const STALE_SECONDS = 180;
const $ = (selector) => document.querySelector(selector);
const view = $('#view');
const now = () => Math.floor(Date.now() / 1000);

const state = { stops: [], byId: new Map(), colors: new Map(), meta: null, alerts: null, route: null, visit: 0, refresh: null, popup: null, busRequest: 0, findNearby: false };
const map = createMap($('#map'), {
  onStop: openStopPopup,
  onRoute: (id) => { location.hash = `#/route/${id}`; },
});

const sheet = createSheet({ main: $('main'), handle: $('#sheetHandle'), onResize: () => map.resize() });

/* ---------- 저장 (비공개 모드 등에서 막혀도 화면은 동작) ---------- */
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(`church-ltc-${key}`)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(`church-ltc-${key}`, JSON.stringify(value)); } catch { /* 저장 불가 */ }
}
const favorites = () => load('favorites', []).filter((id) => state.byId.has(id));

/* ---------- 조각 ---------- */
function badge(id, tag = 'span') {
  const color = state.colors.get(id) || '#123a63';
  const link = tag === 'a' ? ` href="#/route/${esc(id)}" aria-label="${esc(routeName(id))}번 노선"` : '';
  return `<${tag} class="badge"${link} style="background:${color};color:${inkOn(color)}">${esc(routeName(id))}</${tag}>`;
}
function stopRow(stop, note = '') {
  return `<li><a class="row" href="#/stop/${esc(stop.id)}"><span class="row-main"><strong lang="en">${esc(stop.name)}</strong>
    <small>정류장 ${esc(stop.code)}${note ? ` · ${esc(note)}` : ''}</small></span><span class="badges">${stop.routes.map((r) => badge(r)).join('')}</span></a></li>`;
}
const activeAlerts = () => (state.alerts || []).filter((a) => !a.periods.length || a.periods.some(([s, e]) => s <= now() && (!e || e >= now())));
const alertTitle = (title) => ({ DETOUR: '우회 운행', 'STOP CLOSURE': '정류장 폐쇄' })[title.toUpperCase()] || title;
function alertCard(alert) {
  return `<details class="alert"><summary><span class="alert-kind">${esc(alertTitle(alert.title))}</span><span class="badges">${alert.routes.map((r) => badge(r)).join('')}</span>
    <span class="alert-line" lang="en">${esc(alert.body.split('\n').find((l) => l && !/^the following/i.test(l)) || '')}</span></summary><p lang="en">${esc(alert.body)}</p></details>`;
}
const failure = (message) => `<p class="note error" role="alert">${esc(message)} <button type="button" data-action="retry">다시 시도</button></p>`;

/* ---------- 화면 ---------- */
function showHome() {
  const favs = favorites();
  view.innerHTML = `<h1 class="sr-only">버스 도착 안내</h1>
    <label class="search"><span class="sr-only">정류장 검색</span><input id="search" type="search" autocomplete="off" placeholder="정류장 번호 또는 영문 거리 이름" /></label>
    <button class="primary" type="button" data-action="nearby">내 주변 정류장 찾기</button>
    <div id="results" aria-live="polite">${favs.length
      ? `<h2>즐겨찾기</h2><ul class="list">${favs.map((id) => stopRow(state.byId.get(id))).join('')}</ul>`
      : '<p class="note">정류장 표지판의 번호나 거리 이름(예: Dundas)으로 찾아보세요. 자주 타는 정류장은 ☆를 눌러 두면 여기에 나타납니다.</p>'}</div>`;
  const initial = $('#results').innerHTML;
  $('#search').addEventListener('focus', sheet.expandList); // 자판이 올라와도 결과가 보이게
  $('#search').addEventListener('input', (event) => {
    const query = event.target.value.trim();
    const found = searchStops(state.stops, query);
    $('#results').innerHTML = !query ? initial : found.length
      ? `<ul class="list">${found.map((s) => stopRow(s)).join('')}</ul>`
      : '<p class="note">맞는 정류장이 없습니다. 번호나 영문 거리 이름을 확인해 주세요.</p>';
  });
}

function findNearby() {
  const visit = state.visit;
  const results = $('#results');
  if (!navigator.geolocation) { results.innerHTML = '<p class="note error">이 브라우저는 위치 기능을 지원하지 않습니다.</p>'; return; }
  results.innerHTML = '<p class="note">위치를 확인하는 중입니다…</p>';
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    if (visit !== state.visit) return;
    const me = [coords.latitude, coords.longitude];
    const near = state.stops.map((s) => ({ s, d: distance(me, [s.lat, s.lon]) })).sort((a, b) => a.d - b.d).slice(0, 10);
    if (near[0].d > 20_000) { results.innerHTML = '<p class="note">현재 위치가 런던 버스 운행 지역 밖입니다. 정류장을 검색해 주세요.</p>'; return; }
    sheet.revealMap();
    map.showMe(me);
    results.innerHTML = `<h2>가까운 정류장</h2><ul class="list">${near.map(({ s, d }) => stopRow(s, d < 1000 ? `${Math.round(d / 10) * 10}m` : `${(d / 1000).toFixed(1)}km`)).join('')}</ul>`;
  }, (error) => {
    if (visit !== state.visit) return;
    results.innerHTML = `<p class="note error">${error.code === 1 ? '위치 권한이 꺼져 있습니다. 브라우저 설정에서 허용하거나 정류장을 검색해 주세요.' : '위치를 확인하지 못했습니다. 다시 시도하거나 정류장을 검색해 주세요.'}</p>`;
  }, { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 });
}

function showStop(id) {
  const stop = state.byId.get(id);
  if (!stop) { view.innerHTML = '<p class="note error">없는 정류장입니다. <a href="#/">정류장 찾기</a></p>'; return; }
  const visit = state.visit;
  const isFavorite = favorites().includes(id);
  map.showStop(stop);
  view.innerHTML = `<header class="view-head"><div><h1 lang="en">${esc(stop.name)}</h1><p>정류장 ${esc(stop.code)}</p></div>
      <button class="star" type="button" data-action="favorite" data-id="${esc(id)}" aria-pressed="${isFavorite}" aria-label="즐겨찾기">${isFavorite ? '★' : '☆'}</button></header>
    <div class="badges">${stop.routes.map((r) => badge(r, 'a')).join('')}</div>
    <div id="stopAlerts"></div><p id="freshness" class="freshness"></p>
    <div id="arrivals"><p class="note">도착 정보를 불러오는 중입니다…</p></div>`;

  state.refresh = async () => {
    const found = await loadArrivals(id);
    if (visit !== state.visit) return;
    if (!found) { $('#arrivals').innerHTML = failure('도착 정보를 불러오지 못했습니다.'); return; }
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
const freshnessText = (live) => (live ? `실시간 · ${formatClock(live.timestamp)} 기준` : '실시간 정보가 지연되어 시간표 기준으로 표시합니다.');

/* ---------- 지도에서 누른 정류장 ---------- */
function openStopPopup(stop) {
  // 노선을 보던 중이면 그 노선의 도착만 보여주고, 화면은 그대로 둡니다.
  sheet.revealMap();
  state.popup = { stop, route: state.route };
  map.openStopPopup(stop, popupHtml(state.popup, '<p class="note">불러오는 중입니다…</p>'));
  refreshStopPopup();
}
function popupHtml({ stop, route }, body) {
  return `<strong class="popup-title" lang="en">${esc(stop.name)}</strong><small>정류장 ${esc(stop.code)}${route ? ` · ${esc(routeName(route))}번만 표시` : ''}</small>${body}<a href="#/stop/${esc(stop.id)}">전체 도착 시간 보기</a>`;
}
async function refreshStopPopup() {
  const popup = state.popup;
  if (!popup || !map.isStopPopupOpen()) return;
  const found = await loadArrivals(popup.stop.id, popup.route);
  if (popup !== state.popup) return;
  map.updateStopPopup(popupHtml(popup, found
    ? `${arrivalsHtml(found.items.slice(0, 3))}<p class="freshness ${found.live ? 'ok' : 'warn'}">${esc(freshnessText(found.live))}</p>`
    : '<p class="note error">도착 정보를 불러오지 못했습니다. 잠시 후 다시 시도합니다.</p>'));
  syncBusButtons();
}
/** 위치를 보내지 않는 버스에는 '버스 위치' 버튼을 숨깁니다. */
function syncBusButtons() {
  document.querySelectorAll('[data-bus]').forEach((b) => { b.hidden = !map.hasBus(b.dataset.bus); });
}

function arrivalsHtml(items) {
  if (!items.length) return '<p class="note">앞으로 24시간 안에 이 정류장에 서는 버스가 없습니다.</p>';
  const today = serviceDate(now());
  return `<ul class="list arrivals">${items.map((item) => {
    const minutes = Math.floor((item.time - now()) / 60);
    const off = item.status === 'canceled' || item.status === 'skipped';
    const big = off ? (item.status === 'canceled' ? '운행 취소' : '무정차') : minutes < 1 ? '곧 도착' : minutes < 60 ? `${minutes}분` : formatClock(item.time);
    const detail = [
      minutes >= 60 && serviceDate(item.time) !== today && '내일',
      minutes < 60 && formatClock(item.time),
      item.live ? delayText(item.scheduled && item.time - item.scheduled) || '실시간' : !off && '시간표',
    ].filter(Boolean).join(' · ');
    return `<li class="row ${item.live ? 'is-live' : ''} ${off ? 'is-off' : ''}">${badge(item.route, 'a')}<span class="row-main"><strong lang="en">${esc(item.headsign || `Route ${routeName(item.route)}`)}</strong><small>${esc(detail)}</small>${item.bus ? `<button class="locate" type="button" data-bus="${esc(item.bus)}" hidden>버스 위치</button>` : ''}</span><span class="eta">${esc(big)}</span></li>`;
  }).join('')}</ul>`;
}

function showRoutes() {
  view.innerHTML = `<h1>노선</h1><ul class="route-grid">${[...state.colors.keys()].map((id) => `<li>${badge(id, 'a')}</li>`).join('')}</ul>`;
}

async function showRoute(id) {
  if (!state.colors.has(id)) { view.innerHTML = '<p class="note error">없는 노선입니다. <a href="#/routes">노선 목록</a></p>'; return; }
  const visit = state.visit;
  state.route = id;
  view.innerHTML = `<header class="view-head"><h1>${badge(id)} ${esc(routeName(id))}번 노선</h1></header><p class="note">노선을 불러오는 중입니다…</p>`;
  let directions;
  try { directions = await getRoute(id); } catch {
    if (visit === state.visit) view.innerHTML = failure('노선 정보를 불러오지 못했습니다.');
    return;
  }
  if (visit !== state.visit) return;
  const related = activeAlerts().filter((a) => a.routes.includes(id));
  view.innerHTML = `<header class="view-head"><h1>${badge(id)} ${esc(routeName(id))}번 노선</h1></header>
    <label class="field">방면<select id="direction">${directions.map((d, i) => `<option value="${i}">${esc(d.headsign || '방면 표시 없음')}</option>`).join('')}</select></label>
    ${related.length ? `<h2>운행 공지</h2>${related.map(alertCard).join('')}` : ''}
    <h2>정류장</h2><ol class="list" id="routeStops"></ol>`;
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
  view.innerHTML = '<h1>운행 공지</h1><p class="note">공지를 불러오는 중입니다…</p>';
  state.refresh = async () => {
    if (visit !== state.visit) return;
    if (!state.alerts) await loadAlerts();
    if (visit !== state.visit || view.querySelector('details[open]')) return;
    const list = activeAlerts();
    view.innerHTML = `<h1>운행 공지</h1>${!state.alerts ? failure('공지를 불러오지 못했습니다.')
      : list.length ? `<p class="note">공지 본문은 LTC가 제공한 영어 원문입니다.</p>${list.map(alertCard).join('')}` : '<p class="note">현재 공지가 없습니다.</p>'}`;
  };
}

/* ---------- 갱신 ---------- */
async function loadAlerts() {
  try { state.alerts = (await getAlerts()).alerts; } catch { /* 이전 공지를 유지 */ }
}
async function refreshBuses() {
  const request = ++state.busRequest;
  let buses = null;
  try {
    const data = await getVehicles();
    buses = data.vehicles.filter((b) => now() - b.time < STALE_SECONDS);
  } catch { /* 아래에서 비웁니다: 멈춘 위치를 현재 위치처럼 보이지 않게 합니다. */ }
  if (request !== state.busRequest) return; // 늦게 도착한 이전 응답
  const shown = (buses || []).filter((b) => !state.route || b.route === state.route);
  map.setBuses(shown, state.colors);
  syncBusButtons();
  const which = state.route ? `${routeName(state.route)}번 버스` : '버스';
  $('#mapStatus').textContent = !buses ? '버스 위치를 불러오지 못했습니다'
    : shown.length ? `${which} ${shown.length}대 운행 중` : `지금 위치가 확인되는 ${which}가 없습니다`;
}

function navigate() {
  state.visit += 1;
  state.refresh = null;
  state.route = null;
  state.popup = null;
  map.clear();
  sheet.revealList();
  const [, page = '', id = ''] = location.hash.split('/');
  document.querySelectorAll('nav a').forEach((a) => {
    const active = a.dataset.pages.split(' ').includes(page);
    if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  if (page === 'stop' || page === 'route') sheet.revealMap();
  ({ stop: () => showStop(id), routes: showRoutes, route: () => showRoute(id), alerts: showAlerts }[page] || showHome)();
  $('.panel').scrollTop = 0;
  state.refresh?.();
  refreshBuses();
  if (state.findNearby && $('#results')) findNearby();
  state.findNearby = false;
}

view.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'nearby') findNearby();
  if (button.dataset.action === 'retry') navigate();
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
  map.followBus(bus);
});
$('#locate').addEventListener('click', () => {
  if (!state.meta) return;
  sheet.revealList();
  if ($('#results')) { findNearby(); return; }
  state.findNearby = true; // 첫 화면으로 옮긴 뒤 navigate()가 이어서 찾습니다.
  location.hash = '#/';
});
for (const [button, name, on] of [['#theme', 'theme', 'dark'], ['#textSize', 'text', 'large']]) {
  const element = $(button);
  const root = document.documentElement;
  element.setAttribute('aria-pressed', root.dataset[name] === on);
  element.addEventListener('click', () => {
    const next = root.dataset[name] === on ? '' : on;
    root.dataset[name] = next;
    save(name, next);
    if (name === 'theme') map.setDark(next === 'dark');
    element.setAttribute('aria-pressed', next === on);
  });
}

async function start() {
  try {
    const [stops, routes, meta] = await Promise.all([getStops(), getRoutes(), getMeta()]);
    state.stops = stops;
    state.byId = new Map(stops.map((s) => [s.id, s]));
    state.colors = new Map(routes.map((r) => [r.id, r.color]));
    state.meta = meta;
  } catch {
    view.innerHTML = '<p class="note error" role="alert">시간표를 불러오지 못했습니다. 연결을 확인하고 새로고침해 주세요.</p>';
    return;
  }
  if (serviceDate(now()) > state.meta.end) {
    $('#notice').hidden = false;
    $('#notice').textContent = `저장된 시간표가 ${formatDate(state.meta.end)}에 만료되었습니다. 실시간 버스만 표시될 수 있습니다.`;
  }
  map.setStops(state.stops);
  window.addEventListener('hashchange', navigate);
  navigate();
  loadAlerts().then(() => state.refresh?.());
  const refreshArrivals = () => { if (!document.hidden) { state.refresh?.(); refreshStopPopup(); } };
  const refreshMap = () => { if (!document.hidden) refreshBuses(); };
  setInterval(refreshArrivals, REFRESH_MS);
  setInterval(refreshMap, BUS_REFRESH_MS);
  setInterval(() => { if (!document.hidden) loadAlerts(); }, 300_000);
  document.addEventListener('visibilitychange', () => { refreshArrivals(); refreshMap(); });
}
start();
