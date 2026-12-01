# 2027 KBO FA·샐러리캡 현황판

취미왕 블로그(`blog.naver.com/hobbyking14`)와 연결하는 첫 번째 미니 웹툴. 서버 없이 도는 정적 페이지라 GitHub Pages·Vercel에 폴더째 올리면 바로 배포됩니다.

**공개 주소: <https://hobbyking14.github.io/kbo-fa/>** (GitHub Pages, `main` 브랜치 루트)

## 구성

```
kbo-fa-calculator/
├── index.html               화면 골격 (탭 4개 + 현황 요약판 + 팀 샐러리캡 + 푸터 배너)
├── style.css                야구장·전광판 테마, 360px~PC 반응형
├── app.js                   렌더링·집계·필터·계산 로직 (데이터는 JSON만 읽음)
├── data/kbo-2027-fa.json    ← 매일 갱신하는 유일한 파일
├── tools/verify_preview.py  헤드리스 Chromium 렌더링·오버플로·집계 검증
└── preview-*.png            검증용 스크린샷
```

## 화면 구성 (탭 1)

전체 테마는 **야구장 잔디(딥 필드 그린) + 따뜻한 크림 카드 + 야구공 레드 스티치**입니다. 다크 네이비 SaaS 대시보드 톤을 걷어내고, 전광판·라인업 카드·베이스볼 카드의 질감으로 다시 잡았습니다.

1. **상단 전광판(SCOREBOARD)** — 필터 위에 붙는 자동 집계판.
   - FA 승인 선수 총인원, 계약 완료율 게이지, ★ 관심 선수 수
   - **`계약 완료` / `미계약 잔여` 버튼** — 각각 누르면 버튼 바로 아래에 계약자·협상자 **요약 명단**이 펼쳐집니다. 선수명 · 구단·등급·포지션 · 계약 결과(금액·기간) 또는 협상 상황 한 줄이 한 표에 정리되고, 선택된 버튼은 앰버 테두리로 표시되며 다시 누르면 접힙니다. 명단의 선수를 누르면 필터가 초기화되며 해당 선수 카드로 이동합니다.
   - 잔여 인원 등급별(A/B/C) 인원·비중 막대
   - 구단별 카드 10개(전체·완료·잔여 + 잔여 등급 분포). 카드를 누르면 아래 목록이 그 구단만 표시
2. **필터** — 구단 칩 · 등급 · 이름 검색
3. **선수 카드** — 구단 컬러 유니폼 배지(가슴에 포지션 2글자 `선발`·`불펜`·`포수`·`내야`·`외야`)와 구단 컬러 상단 띠. 이름 아래 줄에 `투수 · 선발` / `포수` / `내야수` / `외야수`를 함께 적었습니다. 선수 얼굴 사진과 등번호는 넣지 않았습니다(초상권·저작권 리스크, 등번호 미확인).
4. **카드 하단 링크** — 취미왕 블로그에 그 선수 분석 글이 있으면 **블로그 상세 분석 보기**를 메인 버튼으로, 없으면 **관련 보도**(언론 기사 1건)만 달았습니다. 기사·블로그 링크는 모두 새 창으로 열립니다.
5. **탭 4 팀 샐러리캡(경쟁균형세)** — 구단을 고르면 2025시즌 공시된 상위 40명 보수 총액이 들어갑니다. 신규 FA 계약 총액·기간(연평균 자동 계산), 예외 선수 연봉(7시즌 이상 1명·50% 제외)을 넣으면 2027 상한(151억 1,709만 원) 대비 여유/초과와 야구발전기금(1회 30% · 2회 연속 50% · 3회 연속 100% + 1라운드 지명권 9단계 하락), 2027년부터 도입되는 하한(60억 6,538만 원) 미달액까지 계산합니다.

모든 숫자는 `players[]`에서 그때그때 세므로 JSON만 고치면 전광판·구단 카드·필터·요약 명단이 함께 바뀝니다.

## 로컬에서 보기

```bash
cd web-tools/kbo-fa-calculator
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

`index.html`을 파일로 직접 열면 브라우저가 `fetch()`를 막아 데이터가 비어 보입니다. 로컬 서버나 배포 주소로 열어 주세요.

## 데이터 갱신 (매일 KBO 모니터링)

1. `scheduled-actions/⚾-kbo-스토브리그-kia-fa-모니터링/notes.md`의 최신 선수별 현황을 확인.
2. `data/kbo-2027-fa.json`만 수정 — 화면 코드는 건드리지 않습니다.
3. `meta.updatedLabel`을 새 기준 시각으로 바꾸면 헤더·푸터에 자동 반영.

### JSON 스키마 요약

| 키 | 설명 |
| --- | --- |
| `meta` | `updatedLabel`, `faApproved`, `note`, `sources[]` |
| `rules.compensation` | 등급별 `withPlayer`(배수), `noPlayer`(배수), `protected`(보호선수) |
| `rules.foreignCap` | `base`(400), `renewalStep`(10), `maxRenewalYears`, `penalty[3]` |
| `rules.asiaQuota` | `base`(20), `renewalStep`(10) |
| `rules.competitiveBalance` | `season`, `cap`(151.1709억), `floor`(60.6538억), `penalty[3]`(0.3/0.5/1.0), `pickDropAt`, `pickDrop`, `floorPenalty[3]`, `exemptRatio`(0.5), `scope`, `sources[]` |
| `players[]` | `id, name, club, grade, pos, role(투수만 "선발"/"불펜"), status("계약 완료"/"협상 중"), watch, salary2026, contract{years,total,guaranteed,option}, blog{title,url}, press{source,title,url}, rumor, date, note` |
| `posting` | `name, club, deadline, deadlineLabel, note, detail, blog{title,url}` |
| `teamPayroll[]` | `club, total2025(억), note` — 구단 보수 상위 40명 합계(2025시즌 KBO 공시) |
| `foreignClubs[]` | `club, note, players[{name, amount(만$), renew(연차), status}]` |
| `asiaQuota[]` | `club, name, amount(만$), renew, status` |
| `clubColors` | 구단 상징색 (카드 좌측 바·필터 점) |

`amount`·`salary2026`은 모르면 `null`로 두세요. 화면은 `null`을 "미정"으로 표시하고 합계에서 0으로 계산합니다.

## 배포 (현재 운영 중)

- **GitHub Pages**: <https://github.com/hobbyking14/kbo-fa> 의 `main` 브랜치 루트를 그대로 서빙합니다. 데이터만 고쳐 푸시하면 1~2분 안에 공개 주소에 반영됩니다.
  ```bash
  git clone https://github.com/hobbyking14/kbo-fa.git
  cp data/kbo-2027-fa.json kbo-fa/data/
  git -C kbo-fa commit -am "데이터 갱신 2026-12-01" && git -C kbo-fa push
  ```
- **Vercel**: 프로젝트 루트를 이 폴더로 지정하면 정적 사이트로 배포됩니다.
- 상대 경로(`style.css`, `data/...`)만 쓰므로 하위 경로 배포도 그대로 동작합니다.

## 광고·제휴 슬롯

- `AD_SLOT_2`(본문 하단) — **쿠팡 파트너스 다이나믹 배너 사용 중**. 배너 ID `1061131`, trackingCode `AF6264525`, 680x140(카테고리 베스트·스포츠/레저), template `carousel`. 밝은 카드 안에 넣고 바로 아래에 공정위 필수 고지 문구(`*이 포스팅은 쿠팡 파트너스 활동의 일환으로 이에 따른 일정액의 수수료를 제공받습니다.`)를 눈에 띄게 두었습니다. 모바일에서는 위젯이 폭에 맞춰 줄어들어 가로 스크롤이 생기지 않습니다.
- `AD_SLOT_1` — 현황 요약판 위 (탭 1 상단). 아직 비어 있습니다.
- `AD_SLOT_3` — 푸터 위. 아직 비어 있습니다.

## 렌더링 검증

```bash
LD_LIBRARY_PATH=/workspace/vendor/libs/usr/lib/x86_64-linux-gnu python3 tools/verify_preview.py
```

- 390px·1440px 스크린샷을 `preview-mobile.png`·`preview-desktop.png`로 다시 저장 (탭 2·3, 요약 명단 펼친 화면 포함)
- 360px까지 가로 오버플로 0 확인, 넘치는 요소가 있으면 목록으로 출력
- `계약 완료`/`미계약 잔여` 버튼의 펼침·접힘, 명단 행 수(전체 기준 4명·18명), 행 클릭 시 카드 이동까지 자동 확인
- JSON에서 직접 계산한 집계값과 화면 숫자를 함께 출력해 대조
- 탭 4 계산값은 `팀 샐러리캡` 계산기로 직접 확인 (예: 삼성 132.07억 + 200억÷4년 = 182.07억 → 상한 151.17억 대비 30.9억 초과, 1회 야구발전기금 9.27억)

## 데이터 출처·주의

KBO 공시, 구단 발표, 언론 보도(2026-12-01 확인)를 종합했습니다. 확정 계약과 보도·루머를 카드에서 구분해 표기하며, 비공식 팬 도구입니다. 규정 수치(보상 200/300·100/200·150%, 외인 400만$+연차 10만$, 아시아쿼터 20만$+10만$, 경쟁균형세 상한 151억 1,709만 원·하한 60억 6,538만 원·제재 30/50/100%)는 KBO 발표를 따랐습니다. 구단별 보수 총액은 2025시즌 KBO 공시(2025-12-18)로, 2026시즌 계약은 반영 전입니다. 계약·영업·시세 정보는 바뀔 수 있으니 중요한 판단 전 원문을 확인하세요.
