import L from 'leaflet';

/** 좌표: OpenStreetMap. 학교 로고와 상징색은 쓰지 않습니다. */
export const SCHOOLS = [
  { name: 'Fanshawe College', lat: 43.0127, lon: -81.1995, address: '1001 Fanshawe College Blvd, London, ON', url: 'https://www.fanshawec.ca/' },
  { name: 'Western University', lat: 43.0086, lon: -81.2733, address: '1151 Richmond St, London, ON', url: 'https://www.uwo.ca/' },
];

/** 학사모를 넣은 표지. 성당보다 작게 그립니다. 아래 끝이 실제 위치입니다. */
export const schoolIcon = () => L.divIcon({
  className: 'school', iconSize: [30, 36], iconAnchor: [15, 35], popupAnchor: [0, -33],
  html: `<svg viewBox="0 0 44 52" width="30" height="36" aria-hidden="true">
    <path d="M22 50 14 40.500a19.500 19.500 0 1 1 16 0Z" fill="#0b6b70" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
    <path d="M22 12 36 18.500 22 25 8 18.500Z" fill="#fff"/>
    <path d="M14 23.500v6c2 2.300 5 3.500 8 3.500s6-1.200 8-3.500v-6l-8 3.700Z" fill="#fff"/>
    <path d="M34 19.500v9" stroke="#f2b632" stroke-width="2.500" stroke-linecap="round"/>
  </svg>`,
});
