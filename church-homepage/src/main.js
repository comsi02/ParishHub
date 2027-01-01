import { setupWeather } from './weather.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** 예전 워드프레스 글 주소(?vid=87)로 들어오면 새 주소로 보냅니다. */
const oldPost = new URLSearchParams(location.search).get('vid');
if (/^\d+$/.test(oldPost ?? '') && /^\/news\/(notices|bulletin)\/$/.test(location.pathname)) {
  location.replace(`${location.pathname}${oldPost}/`);
}

function setupMenu() {
  const header = $('.site-header');
  const toggle = $('.menu-toggle');
  const setOpen = (open) => {
    header.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open);
  };
  toggle.addEventListener('click', () => setOpen(!header.classList.contains('open')));
  for (const button of $$('.sub-toggle')) {
    button.addEventListener('click', () => {
      const open = button.parentElement.classList.toggle('expanded');
      button.setAttribute('aria-expanded', open);
    });
  }
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    setOpen(false);
    if (header.contains(document.activeElement)) document.activeElement.blur();
  });
}

function setupSlides() {
  const slides = $$('.slides img');
  if (slides.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let current = 0;
  const advance = async () => {
    const next = (current + 1) % slides.length;
    const image = slides[next];
    if (!image.src) image.src = image.dataset.src;
    try {
      await image.decode();
      slides[current].classList.remove('on');
      image.classList.add('on');
    } catch { /* 받지 못한 사진은 건너뜁니다. */ }
    current = next;
    setTimeout(advance, 4000);
  };
  setTimeout(advance, 4000);
}

/** items를 size개씩 나눠 보여주고 nav에 쪽 번호를 그립니다. */
function paginate(items, nav, size) {
  const pages = Math.ceil(items.length / size);
  const show = (page) => {
    items.forEach((item, index) => { item.hidden = Math.floor(index / size) !== page; });
    nav.replaceChildren(...(pages < 2 ? [] : Array.from({ length: pages }, (_, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = index + 1;
      if (index === page) button.setAttribute('aria-current', 'page');
      button.addEventListener('click', () => show(index));
      return button;
    })));
  };
  show(0);
}

function setupBoard(board) {
  const rows = $$('tbody tr', board);
  const nav = $('.pager', board);
  const form = $('form', board);
  const tabs = $$('.tabs button', board);
  let category = '';
  const update = () => {
    const word = form.q.value.trim().toLowerCase();
    const found = rows.filter((row) => (!category || row.dataset.category === category)
      && $('.subject', row).textContent.toLowerCase().includes(word));
    rows.forEach((row) => { row.hidden = true; });
    paginate(found, nav, 24);
    $('.board-empty', board).hidden = found.length > 0;
  };
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      category = tab.dataset.category;
      tabs.forEach((other) => other.setAttribute('aria-pressed', other === tab));
      update();
    });
  }
  form.addEventListener('submit', (event) => { event.preventDefault(); update(); });
  form.q.addEventListener('input', update);
  update();
}

function setupEvents(section) {
  paginate($$('.events > li', section), $('.pager', section), 3);
  const buttons = $$('.views button', section);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      $('.events', section).classList.toggle('as-list', button.dataset.view === 'list');
      buttons.forEach((other) => other.setAttribute('aria-pressed', other === button));
    });
  }
}

const toTop = $('.to-top');
addEventListener('scroll', () => toTop.classList.toggle('on', scrollY > 300), { passive: true });

setupMenu();
setupSlides();
setupWeather($('.weather'), document.documentElement.dataset.season);
$$('[data-board]').forEach(setupBoard);
$$('[data-events]').forEach(setupEvents);
