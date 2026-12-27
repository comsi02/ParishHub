import { getLang } from './i18n.js';

const ZONE = 'America/Toronto';
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const LOCALES = { ko: 'ko-KR', en: 'en-CA' };
const clocks = Object.fromEntries(Object.entries(LOCALES).map(([lang, locale]) => [
  lang, new Intl.DateTimeFormat(locale, { timeZone: ZONE, hour: 'numeric', minute: '2-digit' }),
]));

function local(epoch) {
  return Object.fromEntries(parts.formatToParts(epoch * 1000).map((p) => [p.type, p.value]));
}

/** 런던 현지 날짜(YYYYMMDD). offset으로 전날·다음 날을 구합니다. */
export function serviceDate(epoch, offset = 0) {
  const p = local(epoch);
  return new Date(Date.UTC(+p.year, p.month - 1, +p.day + offset)).toISOString().slice(0, 10).replaceAll('-', '');
}

/** GTFS 시각의 기준점은 자정이 아니라 '정오 − 12시간'입니다. 서머타임 전환일에 둘이 달라집니다. */
export function serviceStart(date) {
  const noonUtc = Date.UTC(+date.slice(0, 4), date.slice(4, 6) - 1, +date.slice(6), 12) / 1000;
  const p = local(noonUtc);
  const offset = Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second) / 1000 - noonUtc;
  return noonUtc - offset - 12 * 3600;
}

export const formatClock = (epoch) => clocks[getLang()].format(epoch * 1000);
export const formatDate = (date) => new Intl.DateTimeFormat(LOCALES[getLang()], { timeZone: 'UTC', month: 'long', day: 'numeric' })
  .format(Date.UTC(+date.slice(0, 4), date.slice(4, 6) - 1, +date.slice(6)));
