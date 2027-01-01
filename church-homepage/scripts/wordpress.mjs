/** 워드프레스(망보드, WP Event Manager) HTML을 읽는 함수들입니다. */

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export const decode = (text) => text
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&([a-z]+);/g, (all, name) => ENTITIES[name] ?? all);

const text = (html = '') => decode(html.replace(/<[^>]+>/g, '')).replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim();
const escape = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const parseListIds = (html) => [...html.matchAll(/[?&;]vid=(\d+)/g)].map((match) => Number(match[1]));

/** 허용한 태그만 속성 없이 남깁니다. 그림은 {{image0}} 자리표시자로 바꿔 둡니다. */
export function cleanBody(html) {
  const images = [];
  const body = html
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, '')
    .split(/(<[^>]+>)/)
    .map((part) => {
      if (!part.startsWith('<')) return escape(decode(part).replace(/[\u200b\ufeff]/g, ''));
      const [, close, name] = part.match(/^<(\/?)([a-z0-9]+)/i) ?? [];
      const tag = name?.toLowerCase();
      if (tag === 'img') {
        const source = decode(part.match(/\bsrc="([^"]+)"/)?.[1] ?? '');
        if (!/^https?:/.test(source)) return '';
        images.push(source);
        return `<img src="{{image${images.length - 1}}}" alt="" loading="lazy">`;
      }
      if (tag === 'a' && !close) {
        const href = decode(part.match(/\bhref="([^"]+)"/)?.[1] ?? '');
        return /^(https?:|mailto:|tel:|\/)/.test(href) ? `<a href="${escape(href)}">` : '<a>';
      }
      return ['p', 'br', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'a', 'h2', 'h3', 'h4'].includes(tag) ? `<${close}${tag}>` : '';
    })
    .join('')
    .replace(/<p>(\s|<br>)*<\/p>/g, '')
    .replace(/(\s*<br>\s*)+<\/(p|li)>/g, '</$2>')
    .trim();
  return { body, images };
}

export function parsePost(html, id) {
  const row = (name) => html.match(new RegExp(`<tr id="mb_[a-z]+_tr_${name}">([\\s\\S]*?)</tr>`))?.[1] ?? '';
  const [, title, date] = row('title').match(/<td><span[^>]*>([\s\S]*?)<\/span><span[^>]*>([\s\S]*?)<\/span>/) ?? [];
  if (!title) throw new Error(`글 ${id}의 형식을 읽지 못했습니다.`);
  const { body, images } = cleanBody(row('content').match(/<td[^>]*>([\s\S]*)<\/td>/)?.[1] ?? '');
  return {
    id,
    title: text(title),
    date: text(date),
    category: text(row('category1').match(/<td>([\s\S]*)<\/td>/)?.[1]),
    author: text(row('user_name').match(/role="button"><span>([\s\S]*?)<\/span>/)?.[1]),
    body,
    images,
    attachments: [...html.matchAll(/sendBoardFileData\((\d+),'([^']+)'\)[\s\S]*?class="file-size">\(([^)]+)\)/g)]
      .map(([, file, name, size]) => ({ id: file, name: decode(name), size })),
    tags: [...row('tag').matchAll(/<span>#([^<]+)<\/span>/g)].map((match) => decode(match[1])),
  };
}

export function parseEvents(html) {
  return html.split('<div class="wpem-event-box-col').slice(1).map((box) => {
    const pick = (pattern) => text(box.match(pattern)?.[1]);
    const moments = [...pick(/date-time-text">([\s\S]*?)<\/span>/)
      .matchAll(/(\d{4}-\d\d-\d\d)(?: @ (\d\d):(\d\d) (오전|오후))?/g)]
      .map(([, date, hour, minute, half]) => (hour
        ? `${date}T${String((Number(hour) % 12) + (half === '오후' ? 12 : 0)).padStart(2, '0')}:${minute}` : date));
    const place = pick(/location-text">([\s\S]*?)<\/span>/);
    return {
      id: Number(box.match(/post-(\d+)/)[1]),
      title: pick(/heading-text">([\s\S]*?)<\/h3>/),
      start: moments[0],
      end: moments[1] ?? null,
      place: place === '-' ? '' : place,
      image: decode(box.match(/background-image: url\(([^)]+)\)/)?.[1] ?? ''),
    };
  });
}
