/** 시간표를 내려받아 public/gtfs/에 저장합니다. 로컬 zip 경로를 인자로 주면 그 파일을 씁니다. */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { buildGtfs, canReplace, downloadGtfs, today } from '../functions/gtfs.js';

const LIVE = 'https://parish-hub-ltc.web.app/gtfs/';
const OUT = new URL('../public/gtfs/', import.meta.url);

async function live(name) {
  const response = await fetch(LIVE + name, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${name} ${response.status}`);
  return response.json();
}

/** 새 시간표가 아직 시작 전이면, 배포로 덮어쓰지 않도록 운영 중인 시간표를 그대로 가져옵니다. */
async function copyLive() {
  const output = new Map();
  for (const name of ['meta.json', 'stops.json', 'routes.json']) output.set(name, await live(name));
  const names = [...output.get('stops.json').map(([id]) => `stops/${id}.json`), ...output.get('routes.json').map(({ id }) => `routes/${id}.json`)];
  for (let i = 0; i < names.length; i += 50) {
    await Promise.all(names.slice(i, i + 50).map(async (name) => output.set(name, await live(name))));
  }
  return output;
}

const local = process.argv[2];
const { zip, etag } = local ? { zip: new Uint8Array(await readFile(local)) } : await downloadGtfs();
let output = buildGtfs(zip, etag);
if (!local && output.get('meta.json').start > today()) {
  const next = output.get('meta.json');
  if (!canReplace(await live('meta.json'), next, today())) {
    console.log(`새 시간표는 ${next.start}부터라 지금 쓰는 시간표를 유지합니다.`);
    output = await copyLive();
  }
}

// 폴더를 통째로 바꾸면 켜져 있는 개발 서버가 파일이 지워진 줄 알고 404로 처리합니다. 달라진 파일만 고쳐 씁니다.
await mkdir(new URL('stops/', OUT), { recursive: true });
await mkdir(new URL('routes/', OUT), { recursive: true });
for (const [name, data] of output) {
  const file = new URL(name, OUT);
  const text = JSON.stringify(data);
  if (await readFile(file, 'utf8').catch(() => null) !== text) await writeFile(file, text);
}
for (const folder of ['', 'stops/', 'routes/']) {
  for (const entry of await readdir(new URL(folder, OUT), { withFileTypes: true })) {
    if (entry.isFile() && !output.has(folder + entry.name)) await rm(new URL(folder + entry.name, OUT));
  }
}
const meta = output.get('meta.json');
console.log(`시간표 ${meta.version}: 정류장 ${output.get('stops.json').length}, 노선 ${output.get('routes.json').length}, 유효기간 ${meta.start}~${meta.end}`);
