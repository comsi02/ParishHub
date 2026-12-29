/**
 * 운영 중인 Hosting 버전을 복제해 /gtfs/ 파일만 새 시간표로 바꿔 공개합니다.
 * 화면 코드는 건드리지 않고, 모든 파일이 한 번에 바뀝니다.
 */
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { applicationDefault } from 'firebase-admin/app';
import { buildGtfs, canReplace, downloadGtfs, today } from './gtfs.js';

const API = 'https://firebasehosting.googleapis.com/v1beta1/';
const BATCH = 1000;
const compress = promisify(gzip);

async function request(url, { method = 'GET', body, raw } = {}) {
  const { access_token: token } = await applicationDefault().getAccessToken();
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': raw ? 'application/octet-stream' : 'application/json' },
    body: raw || (body && JSON.stringify(body)),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`Hosting ${method} ${new URL(url).pathname.slice(0, 80)} ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return raw ? null : response.json();
}

const currentVersion = async (site) => (await request(`${API}sites/${site}/releases?pageSize=1`)).releases[0].version.name;

async function cloneWithoutGtfs(site, sourceVersion) {
  let operation = await request(`${API}sites/${site}/versions:clone`, { method: 'POST', body: { sourceVersion, exclude: { regexes: ['^/gtfs/.*'] }, finalize: false } });
  for (let i = 0; !operation.done; i += 1) {
    if (i === 60) throw new Error('Hosting 버전 복제가 끝나지 않습니다.');
    await sleep(2000);
    operation = await request(API + operation.name);
  }
  if (operation.error) throw new Error(`Hosting 버전 복제 실패: ${operation.error.message}`);
  return operation.response.name;
}

async function publish(site, output) {
  const source = await currentVersion(site);
  const version = await cloneWithoutGtfs(site, source);
  const paths = {};
  const contents = new Map();
  for (const [name, data] of output) {
    const content = await compress(JSON.stringify(data));
    const hash = createHash('sha256').update(content).digest('hex');
    paths[`/gtfs/${name}`] = hash;
    contents.set(hash, content);
  }
  const entries = Object.entries(paths);
  for (let i = 0; i < entries.length; i += BATCH) {
    const { uploadUrl, uploadRequiredHashes: needed = [] } = await request(`${API}${version}:populateFiles`, { method: 'POST', body: { files: Object.fromEntries(entries.slice(i, i + BATCH)) } });
    for (let j = 0; j < needed.length; j += 20) {
      await Promise.all(needed.slice(j, j + 20).map((hash) => request(`${uploadUrl}/${hash}`, { method: 'POST', raw: contents.get(hash) })));
    }
  }
  await request(`${API}${version}?updateMask=status`, { method: 'PATCH', body: { status: 'FINALIZED' } });
  // 그 사이 사람이 배포했다면 그 배포를 되돌리지 않도록 멈추고, 재시도 때 새 버전에서 다시 시작합니다.
  if (await currentVersion(site) !== source) throw new Error('작업 중 새 배포가 있어 시간표 공개를 멈췄습니다.');
  await request(`${API}sites/${site}/releases?versionName=${version}`, { method: 'POST', body: { message: `시간표 ${output.get('meta.json').version}` } });
}

export async function updateSchedule(site) {
  const live = async (name) => {
    const response = await fetch(`https://${site}.web.app/gtfs/${name}`, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`운영 ${name} ${response.status}`);
    return response.json();
  };
  const current = await live('meta.json');
  const source = await downloadGtfs(current.etag);
  if (!source) return `시간표 변경 없음 (${current.start}~${current.end})`;

  const output = buildGtfs(source.zip, source.etag);
  const next = output.get('meta.json');
  if (!canReplace(current, next, today())) return `새 시간표 대기 중 (${next.start}~${next.end})`;
  const [before, after] = [(await live('stops.json')).length, output.get('stops.json').length];
  if (after < before / 2) throw new Error(`정류장이 ${before}개에서 ${after}개로 줄어 공개하지 않았습니다.`);

  await publish(site, output);
  return `시간표 갱신 완료 (${next.start}~${next.end})`;
}
