# 성당 홈페이지

천주교 캐나다 런던 한인 성당 홈페이지(https://standrewkimlondon.ca)를 워드프레스에서 옮긴 Vite 정적 사이트입니다. 메뉴, 주소, 본문, 사진, 디자인은 기존 사이트를 따릅니다.

## 로컬 실행

```bash
npm install
npm run import   # 주보 PDF 등 첨부파일 내려받기 (처음 한 번)
npm run dev      # http://localhost:5177
npm test
```

## 내용 고치기

| 고칠 것 | 파일 |
| --- | --- |
| 메뉴, 주소, 전화번호, 링크 | `src/site.js` |
| 페이지 본문 (미사 시간, 단체장 명단 등) | `content/pages/<주소>.html` |
| 공지사항, 주보, 행사 | `content/notices.json`, `bulletins.json`, `events.json` |
| 서류양식, 주일학교 게시판 | `content/forms.json`, `youth.json` |
| 계절 디자인과 계절별 사진 | `src/site.js`의 `season`, `SEASON_PHOTOS` |
| 머리말, 꼬리말, 게시판 모양 | `src/render.js`, `src/styles.css` |

`npm run import`는 워드프레스가 운영되는 동안 새 공지·주보·행사를 가져옵니다. `notices.json`, `bulletins.json`, `events.json`은 그때 **새로 쓰이므로**, 워드프레스를 닫기 전에는 이 세 파일을 직접 고치지 마세요.

첨부파일(`public/files/`)은 git에 올리지 않습니다. 이 저장소는 공개되어 있고, 주보에 교우들의 이름이 실리기 때문입니다.

## 계절 디자인

색, 첫 화면 사진, 흩날리는 장식이 계절마다 바뀝니다. 방문한 날의 런던(온타리오) 달을 기준으로 하므로 다시 배포하지 않아도 넘어갑니다.

| 계절 | 달 | 장식 | 대표 사진 |
| --- | --- | --- | --- |
| 봄 | 3~5월 | 꽃잎 | 화관을 쓴 성모상 |
| 여름 | 6~8월 | 은은한 빛 | 푸른 하늘과 성당 |
| 가을 | 9~11월 | 낙엽 | 단풍 든 성당 |
| 겨울 | 12~2월 | 눈 | 눈 덮인 성당 야경 |

- 미리보기: 주소 뒤에 `?season=spring`(`summer`, `autumn`, `winter`, `none`)을 붙입니다.
- 고정하거나 끄기: `src/site.js`의 `season`을 `'winter'`처럼 쓰거나 `''`로 비웁니다.

## 사진 바꾸기

`public/images/slides/`, `public/images/hero/`에 WebP 사진을 넣은 뒤 `npm run photos`를 실행하면 휴대폰용 작은 사진(`public/images/phone/`)이 만들어집니다(`brew install webp` 필요).

사진은 방문자의 브라우저에 30일 동안 저장됩니다. 배포한 뒤 사진을 바꿀 때는 같은 이름으로 덮어쓰지 말고 **새 파일 이름**을 쓰세요. 행사 포스터와 게시글 그림은 하루만 저장되므로 그대로 덮어써도 됩니다.

## 기존 사이트와 다른 점

- 글쓰기·로그인(워드프레스 관리자), 조회수, 추천이 없습니다.
- 지난 행사도 포스터와 날짜를 볼 수 있습니다(기존 사이트는 만료 안내만 표시).
- 예전 글 주소(`/news/bulletin/?vid=87`)는 새 주소(`/news/bulletin/87/`)로 이동합니다.

## 배포

Firebase 프로젝트를 만든 뒤 한 번 연결하고 배포합니다.

```bash
firebase use --add
npm run deploy
```
