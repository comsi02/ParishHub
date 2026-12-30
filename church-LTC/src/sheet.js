import { t } from './i18n.js';

/**
 * 지도와 정보창의 배치. 넓은 화면에서는 버튼으로 정보창을 숨기고,
 * 휴대폰에서는 손잡이로 지도와 목록의 비율을 조절합니다.
 * map: 지도만 · half: 반반 · list: 목록 크게
 */
const MOBILE = matchMedia('(max-width: 559px), (max-width: 760px) and (orientation: portrait)');
const ORDER = ['map', 'half', 'list'];
const DRAG_MIN = 8;

export function createSheet({ main, handle, toggle, close, onResize }) {
  let current = 'half';
  let drag = null;
  let dragged = false;

  let hidden = false;

  function relabel() {
    handle.setAttribute('aria-label', t('sheet', current));
    toggle.setAttribute('aria-label', t(hidden ? 'showPanel' : 'hidePanel'));
    toggle.title = toggle.getAttribute('aria-label');
  }
  function setHidden(next) {
    if (hidden === next) return;
    hidden = next;
    main.classList.toggle('panel-hidden', hidden);
    toggle.setAttribute('aria-expanded', String(!hidden));
    relabel();
    onResize();
  }
  toggle.addEventListener('click', () => setHidden(!hidden));
  close.addEventListener('click', () => {
    setHidden(true);
    toggle.focus({ focusVisible: false }); // 닫힌 창과 함께 초점이 사라지지 않게
  });
  function set(next) {
    current = next;
    main.dataset.sheet = next;
    main.style.removeProperty('--map-height');
    relabel();
    onResize();
  }

  // 마우스로 끌 때 브라우저의 글자 선택·끌어 놓기가 시작되면 조작이 취소됩니다.
  for (const type of ['mousedown', 'dragstart']) handle.addEventListener(type, (event) => event.preventDefault());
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
    /** 지도만 보이게 합니다. */
    hideList() { if (MOBILE.matches) set('map'); else setHidden(true); },
    /** 정보창에 볼 내용이 생기면 숨겨 둔 창을 다시 엽니다. */
    revealList() {
      setHidden(false);
      if (MOBILE.matches && current === 'map') set('half');
    },
    expandList() { if (MOBILE.matches) set('list'); },
  };
}
