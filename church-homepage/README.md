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
| 머리말, 꼬리말, 게시판 모양 | `src/render.js`, `src/styles.css` |

`npm run import`는 워드프레스가 운영되는 동안 새 공지·주보·행사를 가져옵니다. `notices.json`, `bulletins.json`, `events.json`은 그때 **새로 쓰이므로**, 워드프레스를 닫기 전에는 이 세 파일을 직접 고치지 마세요.

첨부파일(`public/files/`)은 git에 올리지 않습니다. 이 저장소는 공개되어 있고, 주보에 교우들의 이름이 실리기 때문입니다.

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
