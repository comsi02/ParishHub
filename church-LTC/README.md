# 런던 버스

캐나다 런던(온타리오)의 버스 도착 정보를 한국어와 영어로 보여주는 Vite 앱입니다. London Transit Commission(LTC)의 공개 데이터를 사용하며 API 키가 필요 없습니다.

- **정류장**: 번호·거리 이름 검색, 내 주변 정류장, 즐겨찾기, 실시간 도착(20초마다 갱신)
- **지도**: 버스 위치를 10초마다 받아 부드럽게 이동 표시, 정류장을 누르면 다음 버스, '버스 위치'로 버스 따라가기, '버스' 버튼으로 표시를 켜고 끔
- **노선**: 최대 5개 노선을 골라 지도에서 함께 보기, 방면별 경로와 정류장, 운행 중인 버스 위치
- **공지**: 우회 운행과 정류장 폐쇄(LTC 영어 원문)

화면 문구는 `src/i18n.js`에 있습니다. 처음에는 브라우저 언어를 따르고(한국어가 아니면 영어), 오른쪽 위 버튼으로 바꾸면 선택을 기억합니다. 정류장 이름, 행선지, 공지 본문은 LTC가 제공하는 영어 그대로입니다.

런던 한인성당(258 Clarke Rd)은 지도에 항상 표시됩니다. 위치와 그림은 `src/church.js`에 있습니다. Fanshawe College와 Western University도 표시합니다(`src/schools.js`). 런던시 경계(`src/london-boundary.json`)는 OpenStreetMap 자료입니다.

지도는 네 구역으로 나뉩니다('구역' 버튼으로 켜고 끔). 1구역은 Adelaide St와 그 남쪽 Sise Rd의 동쪽, 2구역은 Adelaide·Sise~Richmond, 3구역은 Richmond~Wonderland(Richmond St가 끝나는 남쪽은 Horton, Wharncliffe, Southdale, White Oak Rd가 2·3구역 경계), 4구역은 Wonderland Rd 서쪽입니다. 런던 남쪽의 세인트토마스시(`src/st-thomas-boundary.json`)도 1구역입니다. 구역 모양(`src/london-zones.json`)은 OpenStreetMap 도로를 따르고, 도로가 끊긴 곳은 같은 방향으로 이어 점선으로 표시합니다.

정보창은 ✕ 버튼으로 닫고 지도 위 버튼으로 다시 열 수 있습니다. 휴대폰에서는 손잡이를 끌어 지도와 목록의 비율을 바꾸거나 지도만 볼 수 있고, 홈 화면에 추가하면 앱처럼 열립니다.

## 구역 지도 주소

성당 홈페이지에는 https://parish-hub-ltc.web.app/zones 를 씁니다. 저장된 설정과 관계없이 늘 구역은 켜고 버스는 끈 채, 지도만 한국어로 열립니다(`src/page.js`).

```html
<iframe src="https://parish-hub-ltc.web.app/zones" title="런던 구역 지도" style="width:100%;height:600px;border:0" allow="geolocation" loading="lazy"></iframe>
```

## 로컬 실행

```bash
npm install
npm run gtfs   # 시간표 내려받기 (처음 한 번)
npm run dev    # http://localhost:5176
npm test
```

## 데이터

| 자료 | 원본 | 사용 방식 |
| --- | --- | --- |
| 시간표·정류장·노선 | `https://www.londontransit.ca/gtfsfeed/google_transit.zip` | `functions/gtfs.js`가 JSON으로 변환. 로컬은 `npm run gtfs`로 `public/gtfs/`에 저장 (git 제외) |
| 도착 예측·위치·공지 | `http://gtfs.ltconline.ca/` (GTFS-Realtime JSON) | `/api/ltc/*` 프록시 |

실시간 원본은 HTTP 전용이고 CORS 헤더가 없어 브라우저가 직접 읽을 수 없습니다. `functions/ltc.js`가 이를 중계하며, 개발 서버와 Cloud Function이 같은 코드를 씁니다.

원본을 다룰 때 주의할 점:

- 실시간 피드에는 운행 중인 트립만 있고, 지나간 정류장은 빠집니다. 그래서 `src/schedule.js`가 시간표와 합칩니다.
- `delay` 값이 0으로 잘못 나올 때가 있어, 예측 시각과 `schedule_time`의 차이로 지연을 계산합니다.
- 추가 투입된 버스는 정규 운행과 `trip_id`가 같고 `start_time`만 다릅니다. 게다가 ADDED와 DUPLICATED로 두 번 실려 옵니다. 운행은 `trip_id + start_date + start_time`으로 구분합니다.
- 예측이 3분 넘게 갱신되지 않으면 시간표 기준으로 바꾸고 화면에 알립니다.

### 시간표 자동 갱신

Cloud Function `updateGtfs`가 매일 새벽 3시 30분(런던 시각)에 LTC 파일을 확인하고, 바뀌었으면 운영 사이트의 `/gtfs/` 파일만 교체합니다(`functions/publish.js`).

- LTC는 새 시간표를 시작일보다 몇 주 먼저 올리며 그 파일에는 이전 시간표가 없습니다. 그래서 시작일까지 기다렸다가 바꿉니다. `npm run gtfs`도 같은 규칙을 따라, 시작 전이면 운영 중인 시간표를 가져옵니다.
- 정류장 수가 절반 아래로 줄면 잘못된 자료로 보고 바꾸지 않습니다. 실패하면 세 번까지 다시 시도합니다.
- 결과는 `firebase functions:log --only updateGtfs`로 볼 수 있습니다. 실패 알림은 따로 보내지 않습니다.

## 배포

Firebase 프로젝트는 `parish-hub-ltc`, 주소는 https://parish-hub-ltc.web.app 입니다. Node 22 이상과 그 버전에 설치한 Firebase CLI(`npm install -g firebase-tools`)가 필요합니다.

Cloud Functions에서 외부 주소를 호출하므로 Firebase Blaze 요금제가 필요합니다.

```bash
(cd functions && npm install)
npm run deploy
```

## 이용 조건

- 자료: [London Transit Open Data](https://www.londontransit.ca/open-data/) ([이용 약관](https://www.londontransit.ca/open-data/ltcs-open-data-terms-of-use/)). LTC 로고와 공식 표장은 쓸 수 없고, 공식 서비스로 오해하게 해서도 안 됩니다.
- 지도: [OpenFreeMap](https://openfreemap.org)(OpenStreetMap 자료). API 키와 사용량 제한이 없지만 가동 보장도 없는 무료 서비스입니다. 출처 표기를 지우지 마세요. WebGL이 없는 기기는 OSM 그림 타일을 씁니다(`src/basemap.js`).
