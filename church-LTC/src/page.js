/** 성당 홈페이지에 거는 구역 지도 주소(/zones). 저장된 설정과 관계없이 늘 구역만 켠 채 열립니다. */
export const ZONES_PAGE = /^\/zones\/?$/.test(globalThis.location?.pathname ?? '');
