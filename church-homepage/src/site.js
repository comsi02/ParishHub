/** 메뉴, 주소, 페이지별 설정을 한곳에 모아 둔 파일입니다. */

export const SITE = {
  name: 'ST. ANDREW KIM KOREAN CATHOLIC CHURCH',
  title: '천주교 캐나다 런던 한인 성당',
  address: '258 Clarke Rd, London, ON N5W 5E8',
  phone: '(226) 663-8688',
  email: 'koreanmission@ymail.com',
  url: 'https://standrewkimlondon.ca',
  slides: 12,
};

export const LINKS = [
  { label: '카카오톡 채널', url: 'https://pf.kakao.com/_ZeaTxb/114849061' },
  { label: '이번 주 전례', url: 'https://church-daily-mass.web.app/' },
  { label: '주일학교', url: 'https://parish-hub-catechesis.web.app/' },
];

/**
 * 본문은 content/pages/<path>.html 입니다.
 * board가 있으면 그 JSON 게시판을 본문 대신 보여줍니다.
 * hidden은 메뉴에 나오지 않고 주소로만 열리는 페이지입니다.
 */
export const SECTIONS = [
  { label: '본당안내', pages: [
    { path: 'church/saint-andrew-kim', label: '주보성인', en: 'St. Andrew Kim', align: 'left' },
    { path: 'church/mass-guide', label: '미사안내', en: 'Mass Guide' },
    { path: 'church/introduction', label: '본당소개', en: 'Introduction' },
    { path: 'church/priest', label: '신부님', en: 'Priest', align: 'left', hero: 'tall', position: 'top' },
    { path: 'church/history', label: '본당역사', en: 'Parish History' },
    { path: 'church/contact', label: '연락처', en: 'Contact Information', image: 'mass-guide' },
    { path: 'church/pastoral-policy', label: '사목방침', en: 'Pastoral Policy', hidden: true },
  ] },
  { label: '본당공동체', pages: [
    { path: 'parish/pastoral-council', label: '사목협의회', en: 'Pastoral Council' },
    { path: 'parish/organization-introduction', label: '단체소개', en: 'Organization' },
    { path: 'parish/area-introduction', label: '구역소개', en: 'Area Introduction', light: true, position: 'top' },
    { path: 'parish/gospel-sharing', label: '복음나누기', title: '2026년 3월 구역모임', en: 'Gospel Sharing', light: true, hidden: true },
  ] },
  { label: '성당업무', pages: [
    { path: 'office/office-guide', label: '사무실안내', title: '사무실 안내', en: 'Office Guide' },
    { path: 'office/forms', label: '서류양식', en: 'Forms', board: 'forms', position: 'top' },
  ] },
  { label: '본당소식', pages: [
    { path: 'news/notices', label: '공지사항', en: 'Notice', board: 'notices' },
    { path: 'news/bulletin', label: '본당 주보', en: 'Bulletin', board: 'bulletins', heading: '주보 게시판', align: 'left', position: 'left top' },
    { path: 'news/calendar', label: '본당 캘린더', en: 'Calendar', position: 'bottom' },
    { path: 'news/youth-notices', label: '주일학교', en: 'Youth Notice', board: 'youth' },
  ] },
  { label: '신앙생활', pages: [
    { path: 'faith/newcomer-guide', label: '새 교우를 위한 안내', en: 'Newcomer Guide', image: 'calendar' },
    { path: 'faith/introduction-to-catholicism', label: '천주교 소개', en: 'Introduction Catholic', position: 'top' },
    { path: 'faith/sacraments', label: '성사', en: 'Sacramentum', hero: 'high' },
    { path: 'faith/liturgy', label: '전례', en: 'Liturgy' },
    { path: 'faith/funeral-guide', label: '장례안내', en: 'Funeral Guide' },
  ] },
];

export const PAGES = SECTIONS.flatMap((section) => section.pages);
export const BOARDS = ['notices', 'bulletins', 'forms', 'youth'];
