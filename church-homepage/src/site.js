/** 메뉴, 주소, 페이지별 설정을 한곳에 모아 둔 파일입니다. */

export const SITE = {
  name: 'ST. ANDREW KIM KOREAN CATHOLIC CHURCH',
  title: '천주교 캐나다 런던 한인 성당',
  address: '258 Clarke Rd, London, ON N5W 5E8',
  phone: '(226) 663-8688',
  email: 'koreanmission@ymail.com',
  url: 'https://standrewkimlondon.ca',
  /**
   * 계절 디자인
   *   'auto'  날짜에 따라 자동 (봄 3~5월, 여름 6~8월, 가을 9~11월, 겨울 12~2월)
   *   'spring' | 'summer' | 'autumn' | 'winter'  한 계절로 고정
   *   ''      계절 장식 없음
   */
  season: 'auto',
};

const slide = (number) => `/images/slides/${String(number).padStart(2, '0')}.webp`;

/**
 * 계절별 사진입니다. ''는 계절 장식이 없을 때와 계절 사진을 정하지 않은 곳에 씁니다.
 * 색은 src/styles.css의 '계절' 부분에, 꽃잎·낙엽·눈은 src/weather.js에 있습니다.
 *   slides    첫 화면 사진들 (첫 번째가 대표 사진)
 *   band      첫 화면 아래쪽 사진 띠
 *   bulletin  본당 주보 페이지 머리 사진
 */
export const SEASON_PHOTOS = {
  slides: {
    '': Array.from({ length: 12 }, (_, index) => slide(index + 1)),
    spring: [slide(3), slide(1), slide(11), slide(6), slide(13)],
    summer: ['/images/hero/calendar.webp', slide(13), slide(1), slide(6), slide(5)],
    autumn: [slide(12), slide(4), slide(1), slide(2), slide(6), slide(8)],
    winter: [slide(9), slide(1), slide(10), slide(6), slide(5), slide(11)],
  },
  band: {
    '': { src: '/images/hero/bulletin.webp' },
    spring: { src: slide(13), position: 'center 22%' },
    summer: { src: '/images/hero/area-introduction.webp', position: 'center 40%' },
    winter: { src: slide(10), position: 'center 60%' },
  },
  bulletin: {
    '': { src: '/images/hero/bulletin.webp', position: 'left top' },
    spring: { src: slide(3), position: 'center 30%' },
    summer: { src: slide(13), position: 'center 60%' },
    winter: { src: slide(9), position: 'center 78%' },
  },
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
    { path: 'news/bulletin', label: '본당 주보', en: 'Bulletin', board: 'bulletins', heading: '주보 게시판', align: 'left' },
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
export const heroImage = (page) => `/images/hero/${page.image ?? page.path.split('/').pop()}.webp`;
/** 첫 화면의 첫 번째 사진 띠 */
export const INTRO_BAND = '/images/hero/introduction.webp';

/** 휴대폰용으로 따로 만들 사진입니다(npm run photos). 이름은 그대로 두고 /images/phone/tall, wide에 저장합니다. */
export const PHONE_PHOTOS = {
  tall: [...new Set(Object.values(SEASON_PHOTOS.slides).flat())],
  wide: [...new Set([
    ...PAGES.map(heroImage),
    INTRO_BAND,
    ...[SEASON_PHOTOS.band, SEASON_PHOTOS.bulletin].flatMap((photos) => Object.values(photos).map((photo) => photo.src)),
  ])],
};
export const phoneWide = (src) => src.replace(/.*\//, '/images/phone/wide/');

export const BOARDS = ['notices', 'bulletins', 'forms', 'youth'];
