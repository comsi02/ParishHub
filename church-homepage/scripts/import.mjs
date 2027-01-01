/**
 * 지금 운영 중인 워드프레스 홈페이지에서 게시판·행사·첨부파일을 가져옵니다.
 *
 *   npm run import
 *
 * - 글 목록과 본문: content/*.json (git에 저장)
 * - 첨부파일: public/files/ (용량이 크고 개인정보가 있을 수 있어 git에서 제외)
 * 이미 받은 첨부파일은 다시 받지 않습니다.
 */
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEvents, parseListIds, parsePost } from './wordpress.mjs';

const ORIGIN = 'https://standrewkimlondon.ca';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BOARDS = [
  { file: 'notices', board: 'notice', path: '/news/notices/' },
  { file: 'bulletins', board: 'bulletin', path: '/news/bulletin/' },
];

async function request(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(300_000) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
}

/** 서버에 부담을 주지 않도록 동시에 4개까지만 처리하고, 결과는 입력 순서를 지킵니다. */
async function mapLimit(items, work, limit = 4) {
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]);
    }
  }));
  return results;
}

const exists = (path) => stat(path).then((info) => info.size > 0, () => false);

async function save(path, url, options) {
  const target = join(ROOT, 'public', path);
  if (await exists(target)) return;
  const data = Buffer.from(await (await request(url, options)).arrayBuffer());
  if (!data.length) throw new Error(`빈 파일을 받았습니다: ${url}`);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
  console.log(`  ${path} (${(data.length / 1e6).toFixed(1)}MB)`);
}

const photon = (url, width) => {
  const { host, pathname } = new URL(url);
  const source = host === 'i0.wp.com' ? pathname.slice(1) : host + pathname;
  return `https://i0.wp.com/${source}?w=${width}&quality=80&ssl=1`;
};

/** 망보드 첨부파일은 글 페이지의 일회용 값(nonce)으로 경로를 먼저 물어본 뒤 내려받습니다. */
async function downloadAttachment(board, post, attachment) {
  const path = `files/${board.file}/${post.id}/${attachment.name}`;
  if (await exists(join(ROOT, 'public', path))) return path;
  const pageUrl = `${ORIGIN}${board.path}?vid=${post.id}`;
  const page = await request(pageUrl);
  const cookie = page.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
  const nonce = (await page.text()).match(/mb_options\["nonce2"\]\s*=\s*"([^"]+)"/)[1];
  const body = new URLSearchParams(nonce);
  for (const [key, value] of Object.entries({
    mode: 'file', board_action: 'file_download', board_name: board.board,
    file_pid: attachment.id, file_name: attachment.name, action: 'mb_board', admin_page: 'false', hybrid_app: '',
  })) body.set(key, value);
  const headers = { cookie, referer: pageUrl };
  const answer = await (await request(`${ORIGIN}/wp-admin/admin-ajax.php`, { method: 'POST', headers, body })).json();
  if (answer.state !== 'success') throw new Error(`첨부파일을 받지 못했습니다: ${post.id} ${attachment.name} ${answer.message}`);
  // file_path는 이미 URL 인코딩되어 있어 그대로 붙입니다.
  const query = `mb_ext=file&path=${answer.data.file_path}&file_name=${encodeURIComponent(attachment.name)}&type=download`;
  await save(path, `${ORIGIN}/?${query}`, { headers });
  return path;
}

async function importBoard(board) {
  const first = await (await request(ORIGIN + board.path)).text();
  const pages = Math.max(1, ...[...first.matchAll(/board_page=(\d+)/g)].map((match) => Number(match[1])));
  const rest = await mapLimit(Array.from({ length: pages - 1 }, (_, i) => i + 2),
    async (page) => (await request(`${ORIGIN}${board.path}?mode=list&board_page=${page}`)).text());
  const ids = [...new Set([first, ...rest].flatMap(parseListIds))].sort((a, b) => b - a);
  const posts = await mapLimit(ids, async (id) => {
    const post = parsePost(await (await request(`${ORIGIN}${board.path}?vid=${id}`)).text(), id);
    for (const [index, url] of post.images.entries()) {
      const path = `images/posts/${board.file}-${id}-${index + 1}.webp`;
      await save(path, photon(url, 1100), { headers: { accept: 'image/webp' } });
      post.body = post.body.replace(`{{image${index}}}`, `/${path}`);
    }
    delete post.images;
    for (const attachment of post.attachments) {
      attachment.path = `/${await downloadAttachment(board, post, attachment)}`;
      delete attachment.id;
    }
    return post;
  });
  if (!posts.length) throw new Error(`${board.path}에서 글을 찾지 못했습니다.`);
  await writeJson(board.file, posts);
}

async function importEvents() {
  const body = new URLSearchParams({ per_page: '100', page: '1', orderby: 'event_start_date', order: 'DESC' });
  const { html } = await (await request(`${ORIGIN}/em-ajax/get_listings/`, { method: 'POST', body })).json();
  const events = parseEvents(html);
  if (!events.length) throw new Error('행사를 찾지 못했습니다.');
  await mapLimit(events, async (event) => {
    const path = `images/events/${event.id}.webp`;
    await save(path, photon(event.image, 1000), { headers: { accept: 'image/webp' } });
    event.image = `/${path}`;
  });
  await writeJson('events', events);
}

async function writeJson(name, data) {
  await writeFile(join(ROOT, 'content', `${name}.json`), `${JSON.stringify(data, null, 2)}\n`);
  console.log(`${name}: ${data.length}건`);
}

await Promise.all([...BOARDS.map(importBoard), importEvents()]);
