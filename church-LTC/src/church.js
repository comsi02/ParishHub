import L from 'leaflet';

/** 좌표: OpenStreetMap의 성당 건물 위치 */
export const CHURCH = { lat: 42.99801, lon: -81.17202, address: '258 Clarke Rd, London, ON', url: 'https://standrewkimlondon.ca/' };

/** 버스와 정류장 사이에서 눈에 띄도록 크게 그립니다. 아래 가운데가 실제 위치입니다. */
export const churchIcon = () => L.divIcon({
  className: 'church', iconSize: [52, 62], iconAnchor: [26, 60], popupAnchor: [0, -58],
  html: `<svg viewBox="0 0 52 62" width="52" height="62" aria-hidden="true">
    <g stroke="#fff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" fill="#fff"><path d="M26 4v16M20 9.500h12"/><path d="M26 18 41 32v6l7 5v16H4V43l7-5v-6Z"/></g>
    <g stroke="#3a1020" stroke-width="2" stroke-linejoin="round">
      <path d="M4 43l8-5h28l8 5v16H4Z" fill="#fbeed3"/>
      <path d="M12 32h28v27H12Z" fill="#fff8e8"/>
      <path d="M26 18 43 33.500H9Z" fill="#a3213f"/>
      <path d="M21 59V49a5 5 0 0 1 10 0v10Z" fill="#a3213f"/>
      <circle cx="26" cy="37.500" r="3.200" fill="#5aa9e6"/>
    </g>
    <path d="M26 3v16M20 9h12" stroke="#3a1020" stroke-width="5.500" stroke-linecap="round"/>
    <path d="M26 3v16M20 9h12" stroke="#f2b632" stroke-width="3" stroke-linecap="round"/>
  </svg>`,
});
