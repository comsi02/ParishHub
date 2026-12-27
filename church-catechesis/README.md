# church-catechesis (가톨릭 주일학교 & 은총표 관리 시스템)

`ParishHub` 생태계의 주일학교 교리교육 및 출석, 활동 봉사, 은총표(Grace Points) 통합 관리 시스템입니다.
기존 `church-liturgy`와 동일한 Firebase 프로젝트(`parish-hub-liturgy`)를 공유하며, 멀티 호스팅 및 컬렉션 분리 방식으로 설계되었습니다.

---

## 🌟 주요 기능

1. **대시보드 (Dashboard)**
   - 재적 학생 수, 금일 출석 현황, 활동 봉사자 수, 총 발행 은총표 실시간 집계
   - 이번 학기 은총표 랭킹 TOP 5 실시간 표출
   - 교사회(교감, 부교감, 학년별 담임 교사) 명단 및 연락처 바로가기
   - 다음 주일학교 D-Day 카운트다운 (학사 일정 연동)

2. **학사 일정 (Sunday School Calendar)**
   - 토요 수업일·특별행사·휴교일 등록 및 수업/휴교 토글
   - 시즌별 필터, KPI, 시즌 일정만 초기화
   - 대시보드 D-Day·출석 일자·통계 주차와 자동 연동

3. **주일 출석 체크 (Smart Attendance)**
   - 학사 수업일 기준 출석 일자 기본값 및 휴교일 경고
   - 토요 주일학교 일자별 원클릭 출석 체크 (출석 +10 P, 결석)
   - 출석 시 주일 미사 참례 자동 인정
   - 모바일/태블릿 친화적 터치 UI (전원 출석 완료 지원)
   - 출석 시 은총표 자동 적립 및 실시간 대시보드 반영

4. **출석 통계 (Season Analytics)**
   - 시즌/반별 출석률, 월별 추이, 개근·정근
   - 학사 일정 수업일 수 기준 주차·출석률 산정

5. **활동 부서 봉사 관리 (Ministry Activities)**
   - 복사단 (+15 P), 전례부(해설/독서 +10 P), 성가대 (+10 P), 현악 (+10 P), 밴드 (+10 P), 기타 (+5 P)
   - 주일 미사 당일 활동 봉사자 체크인 및 활동 은총표 자동 적립
   - 최근 활동 히스토리 조회

6. **은총표 관리소 (Grace Bank)**
   - 학생별 은총표 자동 계산: `출석 점수 + 활동 점수 + 보너스/추가 점수`
   - 보너스/추가 점수 부여 (사유, 교사 기록)
   - 은총잔치/은총표 나눔 장터용 은총표 차감/사용 지원
   - 학생별 상세 은총표 원장(Ledger) 모달 조회

7. **학생 및 학부모 명부 (Directory)**
   - **학생**: 이름, 세례명, 학년(JK, SK, G1~G12), 성별, 축일(선택), 첫영성체/견진 여부, 활동 부서, 학부모 연결
   - **학부모**: 이름, 세례명, 전화번호, 주소, 자녀 목록, 한부모 가정 표시 지원
   - **교사/반**: 교사회 역할, 자유 합반(Class) 구성

---

## 🚀 로컬 실행 방법

```bash
cd church-catechesis
npm install
npm run dev
```

기본(`.env.development`)은 **Firebase 모드**입니다. Google 로그인과 Firestore(`catechesis_users`, `catechesis_admins` 등)를 운영과 같은 `parish-hub-catechesis` 프로젝트에 연결합니다.

- 배지에 **Firebase 운영 모드**가 보이면 정상입니다.
- 오프라인 데모만 쓰려면 `.env.development`에서 `VITE_PROVIDER=local` 로 바꾸세요.

브라우저에서 `http://localhost:5173` (또는 Vite가 안내한 포트)로 접속하세요.

---

## 🌐 Firebase 멀티 사이트 호스팅 배포 가이드

1. **Firebase 콘솔에서 새 사이트 추가 (최초 1회, 무료)**
   * Firebase 콘솔 → Hosting → 사이트 추가 클릭
   * 사이트 ID 입력: `parish-hub-catechesis` 생성

2. **호스팅 타겟 등록 및 배포**
   ```bash
   firebase target:apply hosting catechesis parish-hub-catechesis
   npm run build
   firebase deploy --only hosting:catechesis
   ```
   배포 후 `https://parish-hub-catechesis.web.app` 주소로 접속 가능합니다.
