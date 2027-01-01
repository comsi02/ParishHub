/**
 * 휴대폰용 작은 사진을 public/images/phone/에 만듭니다. 사진을 바꾸거나 추가한 뒤 실행합니다.
 *   tall/  첫 화면 사진: 세로 화면에 보이는 가운데 부분만 잘라 선명도를 유지합니다.
 *   wide/  페이지 머리 사진과 사진 띠: 전체를 줄입니다.
 * cwebp가 필요합니다: brew install webp
 */
import { execFile } from 'node:child_process';
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { PHONE_PHOTOS } from '../src/site.js';

const run = promisify(execFile);
const file = (path) => fileURLToPath(new URL(`../public${path}`, import.meta.url));

async function size(path) {
  const { stdout } = await run('webpinfo', [path]);
  return ['Width', 'Height'].map((name) => Number(stdout.match(new RegExp(`${name}: (\\d+)`))[1]));
}

function options(kind, width, height) {
  if (kind === 'tall') {
    const cropped = Math.min(width, Math.round(height * 0.75));
    return ['-crop', Math.floor((width - cropped) / 2), 0, cropped, height, ...(height > 1100 ? ['-resize', 0, 1100] : [])];
  }
  const scale = Math.max(900 / width, 460 / height);
  return scale < 1 ? ['-resize', Math.round(width * scale), 0] : [];
}

for (const [kind, photos] of Object.entries(PHONE_PHOTOS)) {
  await mkdir(file(`/images/phone/${kind}`), { recursive: true });
  for (const photo of photos) {
    const from = file(photo);
    const to = file(`/images/phone/${kind}/${basename(photo)}`);
    await run('cwebp', ['-quiet', '-m', '6', '-q', '72', ...options(kind, ...await size(from)).map(String), from, '-o', to]);
    const [before, after] = (await Promise.all([stat(from), stat(to)])).map((info) => info.size);
    if (after > before) await copyFile(from, to);
    console.log(`${kind}/${basename(photo)}  ${Math.round(before / 1000)}KB → ${Math.round(Math.min(before, after) / 1000)}KB`);
  }
}
