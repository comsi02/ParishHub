/** content/의 자료를 완성된 HTML 페이지로 만듭니다. 개발 서버와 빌드가 함께 씁니다. */
import { readFileSync } from 'node:fs';
import { BOARDS, INTRO_BAND, LINKS, PAGES, SEASON_PHOTOS, SECTIONS, SITE, heroImage, phoneWide } from './site.js';

const CONTENT = new URL('../content/', import.meta.url);
const read = (path) => readFileSync(new URL(path, CONTENT), 'utf8');
const readJson = (name) => JSON.parse(read(`${name}.json`));

export const escape = (value) => String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SEASON_SCRIPT = readFileSync(new URL('./season.js', import.meta.url), 'utf8').replace('SETTING;', `${JSON.stringify(SITE.season)};`);
/** 계절마다 사진이 달라지는 요소에 붙입니다. 요소 바로 뒤에 APPLY_SEASON을 두어야 합니다. */
const seasonal = (place) => `data-photos="${escape(JSON.stringify(SEASON_PHOTOS[place]))}"`;
const APPLY_SEASON = '<script>applySeason()</script>';
const href = (path) => escape(encodeURI(path));

const ICONS = {
  down: '<path d="m5 9 7 7 7-7"/>',
  up: '<path d="m5 15 7-7 7 7"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

function header(current) {
  const items = SECTIONS.map(({ label, pages }) => {
    const visible = pages.filter((page) => !page.hidden);
    const active = pages.some((page) => page.path === current);
    return `<li class="has-sub${active ? ' active' : ''}">
        <a href="/${visible[0].path}/">${label}</a><button type="button" class="sub-toggle" aria-label="${label} 하위 메뉴" aria-expanded="false">${icon('down')}</button>
        <ul>${visible.map((page) => `<li><a href="/${page.path}/"${page.path === current ? ' aria-current="page"' : ''}>${page.label}</a></li>`).join('')}</ul>
      </li>`;
  }).join('\n      ');
  return `<a class="skip" href="#content">콘텐츠로 건너뛰기</a>
<header class="site-header">
  <a class="brand" href="/"><img src="/images/logo.png" alt="" width="50" height="50"><span>${SITE.name}</span></a>
  <button type="button" class="menu-toggle" aria-label="메뉴" aria-expanded="false" aria-controls="menu"><span></span></button>
  <nav id="menu" aria-label="주 메뉴">
    <ul>
      <li${current === '' ? ' class="active"' : ''}><a href="/">홈</a></li>
      ${items}
    </ul>
  </nav>
</header>`;
}

const footer = () => `<footer class="site-footer">
  <div class="footer-menu"><strong>Menu</strong>
    <ul><li><a href="/">홈</a></li>${SECTIONS.map(({ label, pages }) => `<li><a href="/${pages[0].path}/">${label}</a></li>`).join('')}</ul>
  </div>
  <div class="footer-links"><strong>Links</strong>
    <ul>${LINKS.map(({ label, url }) => `<li><a href="${url}" target="_blank" rel="noopener">${label}</a></li>`).join('')}</ul>
  </div>
  <div class="footer-contact"><strong>Contact Us</strong>
    <dl>
      <dt>Address</dt><dd>${SITE.address}</dd>
      <dt>Call Us</dt><dd><a class="plain" href="tel:+1${SITE.phone.replace(/\D/g, '')}">${SITE.phone}</a></dd>
      <dt>Email</dt><dd><a href="mailto:${SITE.email}">${SITE.email}</a></dd>
    </dl>
  </div>
</footer>
<a class="to-top" href="#" aria-label="위로 스크롤">${icon('up')}</a>`;

function layout({ path, title, body, description = SITE.title, image = '/images/slides/01.webp' }) {
  const full = title ? `${title} - ${SITE.title}` : SITE.title;
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(full)}</title>
  <script>
${SEASON_SCRIPT}</script>
  <meta name="description" content="${escape(description)}">
  <link rel="canonical" href="${SITE.url}/${path ? `${path}/` : ''}">
  <meta property="og:title" content="${escape(full)}">
  <meta property="og:image" content="${SITE.url}${image}">
  <link rel="icon" href="/icon-192.png">
  <link rel="preload" href="/fonts/NanumSquare-Regular.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/src/styles.css">
  <script type="module" src="/src/main.js"></script>
</head>
<body>
${header(path)}
<main id="content">
${body}
</main>
${footer()}
</body>
</html>
`;
}

function heroPhoto(page) {
  const place = page.path.split('/').pop();
  if (SEASON_PHOTOS[place]) return `<img ${seasonal(place)} alt="" fetchpriority="high">${APPLY_SEASON}`;
  const src = heroImage(page);
  return `<picture><source media="(max-width: 600px)" srcset="${phoneWide(src)}"><img src="${src}" alt=""${page.position ? ` style="object-position:${page.position}"` : ''} fetchpriority="high"></picture>`;
}

function subpage(page, content, { path = page.path, title } = {}) {
  const heading = page.title ?? page.label;
  const classes = ['hero', page.hero && `hero-${page.hero}`, page.align && `hero-${page.align}`, page.light && 'hero-light'].filter(Boolean).join(' ');
  return layout({
    path,
    title: title ?? heading,
    image: heroImage(page),
    body: `<section class="${classes}">
  ${heroPhoto(page)}
  <h1>${heading}</h1>
</section>
<div class="page">
  <div class="page-title"><p>${page.en}</p><h2>${page.hidden ? page.label : heading}</h2></div>
  <div class="page-body">
${content}
  </div>
</div>`,
  });
}

const day = (date) => date.slice(0, 10);

function boardList(page, posts) {
  const categories = [...new Set(posts.map((post) => post.category).filter(Boolean))];
  const rows = posts.map((post) => `<tr data-category="${escape(post.category)}">
      <td class="num">${post.id}</td>
      <td class="subject"><a href="/${page.path}/${post.id}/">${post.category ? `<span class="category">[${escape(post.category)}]</span> ` : ''}${escape(post.title)}</a>${post.attachments.length ? ` ${icon('file')}<span class="sr">첨부파일 있음</span>` : ''}</td>
      <td class="author">${escape(post.author)}</td>
      <td class="date">${day(post.date)}</td>
    </tr>`).join('\n    ');
  return `${page.heading ? `<h3>${page.heading}</h3>` : ''}
<div class="board" data-board>
  <div class="board-tools">
    <div class="tabs">${['', ...categories].map((name, index) => `<button type="button" data-category="${escape(name)}" aria-pressed="${index === 0}">${escape(name || '전체')}</button>`).join('')}</div>
    <form role="search"><input type="search" name="q" aria-label="제목 검색" placeholder="제목"><button>검색</button></form>
  </div>
  <table class="board-list">
    <thead><tr><th class="num">번호</th><th>제목</th><th class="author">작성자</th><th class="date">날짜</th></tr></thead>
    <tbody>
    ${rows}
    </tbody>
  </table>
  <p class="board-empty"${posts.length ? ' hidden' : ''}>등록된 게시물이 없습니다</p>
  <nav class="pager" aria-label="페이지"></nav>
</div>`;
}

function boardPost(page, posts, index) {
  const post = posts[index];
  const near = (label, other) => (other
    ? `<tr><th scope="row">${label}</th><td><a href="/${page.path}/${other.id}/">${escape(other.title)}</a></td><td class="date">${day(other.date)}</td></tr>` : '');
  // 큰 파일(특강 자료 119MB 등)은 미리보기 없이 내려받기만 제공합니다.
  const megabytes = (size) => parseFloat(size) / (size.endsWith('KB') ? 1000 : 1);
  const pdf = post.attachments.find((file) => /\.pdf$/i.test(file.name) && megabytes(file.size) < 20);
  return `<table class="board-view">
  <tbody>
    <tr><th scope="row">제목</th><td>${escape(post.title)}<span class="when">${escape(post.date)}</span></td></tr>
    ${post.category ? `<tr><th scope="row">카테고리</th><td>${escape(post.category)}</td></tr>` : ''}
    <tr><th scope="row">작성자</th><td>${escape(post.author)}</td></tr>
    ${post.attachments.length ? `<tr><th scope="row">첨부파일</th><td>${post.attachments.map((file) => `<a class="attachment" href="${href(file.path)}" download>${icon('file')} ${escape(file.name)} <small>(${escape(file.size)})</small></a>`).join('<br>')}</td></tr>` : ''}
  </tbody>
</table>
${post.body ? `<div class="post-body">${post.body}</div>` : ''}
${pdf ? `<iframe class="pdf" src="${href(pdf.path)}" title="${escape(pdf.name)}" loading="lazy"></iframe>` : ''}
${post.tags.length ? `<p class="tags">${post.tags.map((tag) => `<span>#${escape(tag)}</span>`).join(' ')}</p>` : ''}
<p class="board-actions"><a class="button" href="/${page.path}/">목록</a></p>
<table class="board-near"><tbody>${near('이전', posts[index - 1])}${near('다음', posts[index + 1])}</tbody></table>`;
}

const when = (value) => {
  const [date, time] = value.split('T');
  if (!time) return date;
  const [hour, minute] = time.split(':');
  return `${date} ${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}:${minute}`;
};
const period = ({ start, end }) => {
  if (!end || end === start) return when(start);
  return `${when(start)} - ${day(start) === day(end) && end.includes('T') ? when(end).slice(11) : when(end)}`;
};
const eventFacts = (event) => `<p>${icon('clock')}<span>${period(event)}</span></p>${event.place ? `<p>${icon('pin')}<span>${escape(event.place)}</span></p>` : ''}`;

const DIVIDER = '<svg class="fan" viewBox="0 0 283.5 19.6" preserveAspectRatio="none" aria-hidden="true"><path opacity=".33" d="M0 0v18.8L141.8 4.1l141.7 14.7V0z"/><path opacity=".33" d="M0 0v12.6L141.8 4l141.7 8.6V0z"/><path opacity=".33" d="M0 0v6.4L141.8 4l141.7 2.4V0z"/><path d="M0 0v1.2L141.8 4l141.7-2.8V0z"/></svg>';
const band = (shade, style, attributes = '') => `<div class="band" style="--shade:${shade};${style}" ${attributes}>${DIVIDER}${DIVIDER}</div>`;

function home(data) {
  const cards = data.events.map((event) => `<li><a class="event" href="/event/${event.id}/">
      <div class="event-image"><img src="${event.image}" alt="" loading="lazy"><time datetime="${event.start}"><b>${Number(event.start.slice(8, 10))}</b>${Number(event.start.slice(5, 7))}월</time></div>
      <div class="event-info"><h3>${escape(event.title)}</h3>${eventFacts(event)}</div>
    </a></li>`).join('\n    ');
  return layout({
    path: '',
    body: `<section class="home-hero" aria-label="성당 사진">
  <div class="slides" ${seasonal('slides')}></div>${APPLY_SEASON}
  <noscript><div class="slides"><img class="on" src="/images/slides/01.webp" alt=""></div></noscript>
  <p>${SITE.name}</p>
  <h1>천주교 캐나다 런던 <span>한인 성당</span></h1>
  <canvas class="weather" aria-hidden="true"></canvas>
  <svg class="drift" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true"><path opacity=".5" d="M0 60V30C200 0 380 8 600 30s420 22 600-8v38z"/><path d="M0 60V46c180-22 330-16 520 0s460 14 680-12v26z"/></svg>
</section>
${read('pages/home-prayer.html')}
${band(0.4, `--photo:url(${INTRO_BAND});--phone:url(${phoneWide(INTRO_BAND)})`)}
<section class="home-notices">
  <h2><a href="/news/notices/">notice</a></h2>
  <ul>${data.notices.slice(0, 5).map((post) => `<li><a href="/news/notices/${post.id}/">${escape(post.title)}</a></li>`).join('')}</ul>
</section>
${band(0.1, '', seasonal('band'))}${APPLY_SEASON}
<section class="home-events" data-events>
  <div class="events-head"><h2>Events</h2>
    <div class="views"><button type="button" data-view="box" aria-label="카드로 보기" aria-pressed="true"><i></i></button><button type="button" data-view="list" aria-label="목록으로 보기" aria-pressed="false"><i></i></button></div>
  </div>
  <ul class="events">
    ${cards}
  </ul>
  <nav class="pager" aria-label="행사 페이지"></nav>
</section>`,
  });
}

const eventPage = (event) => layout({
  path: `event/${event.id}`,
  title: event.title,
  image: event.image,
  body: `<article class="event-page">
  <h1>${escape(event.title)}</h1>
  <div class="event-info">${eventFacts(event)}</div>
  <img src="${event.image}" alt="${escape(event.title)} 안내 포스터">
  <p class="board-actions"><a class="button" href="/">행사 목록</a></p>
</article>`,
});

const notFound = () => layout({
  path: '404',
  title: '페이지를 찾을 수 없습니다',
  body: `<article class="event-page"><h1>페이지를 찾을 수 없습니다</h1>
  <p>주소가 바뀌었거나 삭제된 페이지입니다.</p><p class="board-actions"><a class="button" href="/">홈으로</a></p></article>`,
});

/** 주소(예: church/mass-guide) → HTML을 만드는 함수의 Map */
export function routes() {
  const data = Object.fromEntries([...BOARDS, 'events'].map((name) => [name, readJson(name)]));
  const map = new Map([['', () => home(data)], ['404', notFound]]);
  for (const page of PAGES) {
    if (!page.board) {
      map.set(page.path, () => subpage(page, read(`pages/${page.path}.html`)));
      continue;
    }
    const posts = data[page.board];
    map.set(page.path, () => subpage(page, boardList(page, posts)));
    posts.forEach((post, index) => {
      const path = `${page.path}/${post.id}`;
      map.set(path, () => subpage(page, boardPost(page, posts, index), { path, title: post.title }));
    });
  }
  for (const event of data.events) map.set(`event/${event.id}`, () => eventPage(event));
  return map;
}
