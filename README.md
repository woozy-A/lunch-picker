# 밥픽

오늘 상태에 맞춰 점심 메뉴 하나를 빠르게 골라주고, 먹은 기록을 점심로그로 남기는 React SPA입니다.

## 로컬 실행

```bash
npm install
npm run dev
```

터미널에 표시되는 Vite 로컬 주소를 브라우저에서 엽니다.

운영 빌드와 메뉴 데이터 검사는 아래처럼 실행합니다.

```bash
npm run check:data
npm test
npm run build
```

빌드 결과물은 `dist/`에 생성됩니다. 브라우저 Babel 변환 없이 Vite가 JSX와 자산을 미리 빌드합니다.

## GitHub Pages

`main` 브랜치에 푸시하면 `.github/workflows/deploy-pages.yml`이 `dist/`를 빌드해 GitHub Pages에 배포합니다. 저장소의 **Settings → Pages → Source**는 **GitHub Actions**로 설정해야 합니다.

공개 주소: `https://woozy-a.github.io/lunch-picker/`

[검색 등록과 방문·메뉴 통계 설정](docs/search-and-analytics.md): 사이트맵은 기본 제공하며, Google Analytics는 측정 ID 설정과 방문자 동의 전까지 꺼져 있습니다.

[Google 로그인과 Firestore 설정](docs/firebase-auth.md): 비회원은 브라우저에 저장하고, 로그인하면 닉네임과 점심 기록을 계정별로 동기화합니다. 첫 배포 전에 Firestore 규칙을 별도로 게시해야 합니다.

## 메뉴 사진 캐시

외부 이미지 요청을 한 번에 많이 보내면 이미지 제공처에서 제한될 수 있습니다. 새 이미지는 소량씩 받아서 `assets/menu-cache/`에 로컬 캐시로 저장합니다.

```bash
node scripts/cacheMenuImages.js --limit=8 --per-menu=3 --delay=1600
```

- `--limit`: 이번 실행에서 새로 받을 최대 이미지 수
- `--per-menu`: 메뉴 하나당 유지할 로컬 캐시 사진 수
- `--delay`: 이미지 요청 사이 대기 시간(ms)
- `--dry-run`: 다운로드 없이 정리/계획만 확인

자동 추천에는 검수한 로컬 대표 이미지 한 장씩을 사용합니다. 위 캐시 명령은 이전 외부 이미지 자료용입니다. `npm run check:data`에서 로컬 파일 유무와 동일 파일 중복을 검사합니다.

## 구현 범위

- 메뉴 데이터 257개 중 11개는 기록 전용. 나머지 246개에서 식당을 고르는 기준으로 묶은 185가지 점심을 추천
- [직장인 단골 14종과 메뉴 검토 근거](reports/LUNCH_REFRESH_2026-12-27.md): 일반 추첨과 별개로 적용하는 선택 조건
- 기본 추천 185가지 중 169가지는 동일 확률, 별미·특별식 16가지는 상대 가중치로 빈도 조정
- 직장인 상황 기반 필터링: 월급 전, 해장, 혼밥, 팀점심 등
- 기본·종류·예산·단골 추첨은 인기 점수와 무관하게 전체 후보에서 선택. 입맛·상황은 필수 조건을 지킨 전체 후보에서 적합도에 따라 가중 추첨
- 최근 먹은 메뉴 회피와 "오늘은 아님" 피드백 반영
- 메뉴 사진, 근처 식당 검색, 식당 선택 기록 흐름
- 월별 점심 캘린더와 기록 내려받기

### 확인 사항 (2026-12-28)

- 공개 버전 `0d517fc`: Google 로그인 후 직접 결정한 메뉴를 Firestore 원본과 다른 브라우저에서 새로고침한 점심 기록 양쪽에서 확인했습니다.
- 다음 배포 전 로컬 확인: 다른 메뉴를 연속으로 눌러도 사진은 좌우로 섞이고 최종 메뉴만 표시됩니다. 동작 줄이기 모드에서는 즉시 바뀝니다.
- 근처 검색은 클릭 후 지도 탭에서 위치를 요청하고, 거절하거나 3초가 지나면 위치 없이 검색합니다. 이 시간은 네이버 지도 로딩을 제외합니다. 권한 및 지연은 가상 위치로 확인했으며, 다음 배포 시 휴대폰에서 첫 권한 요청과 지도를 확인하세요.

## 파일 구조

- `index.html`: SPA 진입점
- `src/main.jsx`: Vite 앱 부팅 진입점
- `src/App.js`: 추천 로직과 전체 화면 흐름
- `src/nearbySearch.mjs`: 위치 요청, 대기 시간 제한 및 네이버 지도 연결
- `src/firebaseAuth.mjs`: Firebase Authentication 세션, Google 로그인 팝업 및 로그아웃
- `src/firestore.mjs`, `src/useLunchSync.js`: 회원 기록 동기화 및 충돌 처리
- `firestore.rules`: 계정별 접근 제한 및 저장 필드 검증
- `src/FilterModal.js`: 필터 오버레이
- `src/ResultList.js`: 결과 목록
- `src/MenuCard.js`: 메뉴 카드
- `src/DetailModal.js`: 상세/피드백 모달
- `src/mockApi.js`: 메뉴 로딩, 피드백 저장, 인기 순위 Mock API
- `src/data/menus.json`: 메뉴 데이터
- `src/data/lunchGroups.json`: 한 식당에서 고르는 옵션과 검색어. 첫 ID가 대표 ID, aliases는 점심 기록용 별칭
- `scripts/validateMenuData.js`: 메뉴 필드와 로컬 사진 경로 검사
- `.github/workflows/deploy-pages.yml`: GitHub Pages 자동 배포
