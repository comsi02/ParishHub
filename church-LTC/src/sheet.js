import { t } from './i18n.js';

/**
 * 휴대폰에서 지도와 목록의 비율을 손잡이로 조절합니다.
 * map: 지도 크게 · half: 반반 · list: 목록 크게
 */
const MOBILE = matchMedia('(max-width: 559px), (max-width: 760px) and (orientation: portrait)');
const ORDER = ['map', 'half', 'list'];
const DRAG_MIN = 8;

export function createSheet({ main, handle, onResize }) {
  let current = 'half';
  let drag = null;
  let dragged = false;

  const relabel = () => handle.setAttribute('aria-label', t('sheet', current));
  function set(next) {
    current = next;
    main.dataset.sheet = next;
    main.style.removeProperty('--map-height');
    relabel();
    onResize();
  }

  handle.addEventListener('pointerdown', (event) => {
    drag = { y: event.clientY, height: main.firstElementChild.getBoundingClientRect().height };
    dragged = false;
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const moved = event.clientY - drag.y;
    if (Math.abs(moved) >= DRAG_MIN) dragged = true;
    if (dragged) main.style.setProperty('--map-height', `${Math.max(100, drag.height + moved)}px`);
  });
  handle.addEventListener('pointerup', (event) => {
    if (!drag) return;
    const moved = event.clientY - drag.y;
    drag = null;
    if (!dragged) return;
    // 끈 방향으로 한 단계, 길게 끌면 두 단계 옮깁니다.
    const steps = Math.abs(moved) > main.clientHeight * 0.45 ? 2 : Math.abs(moved) > 30 ? 1 : 0;
    const index = ORDER.indexOf(current) - Math.sign(moved) * steps;
    set(ORDER[Math.min(2, Math.max(0, index))]);
  });
  handle.addEventListener('pointercancel', () => { drag = null; set(current); });
  handle.addEventListener('click', () => {
    if (dragged) { dragged = false; return; }
    set({ half: 'list', list: 'map', map: 'half' }[current]);
  });
  set(current);

  return {
    relabel,
    /** 지도에서 무언가를 보여줘야 할 때, 지도가 접혀 있으면 폅니다. */
    revealMap() { if (MOBILE.matches && current === 'list') set('half'); },
    revealList() { if (MOBILE.matches && current === 'map') set('half'); },
    expandList() { if (MOBILE.matches) set('list'); },
  };
}
