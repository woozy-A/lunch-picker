# 밥픽 Google 로그인과 점심 기록 동기화

GitHub Pages에서 웹사이트를 제공하고 Firebase Authentication과 Firestore를 사용합니다. 사이트 배포와 DB 규칙 게시는 별개입니다.

## 운영 설정

1. [BabPick 인증](https://console.firebase.google.com/project/babpick-549c6/authentication/providers)에서 시작하기 → 로그인 방법 → Google을 선택합니다. 사용 설정을 켜고 프로젝트 지원 이메일을 선택한 뒤 저장합니다.
2. Authentication → 설정 → 승인된 도메인에 `woozy-a.github.io`를 추가합니다. 프로토콜과 `/lunch-picker/` 경로는 넣지 않습니다.
3. Firestore의 `(default)` DB를 서울, 프로덕션 모드로 만듭니다. [규칙 탭](https://console.firebase.google.com/project/babpick-549c6/firestore/rules)에서 기본 차단 규칙만 있는지 확인하고 [firestore.rules](../firestore.rules) 전체를 적용한 뒤 게시합니다. 다른 서비스 규칙이 이미 있으면 덮어쓰지 말고 병합 검토하세요. 테스트 모드로 열지 마세요.
4. 프로젝트 소유자가 CLI로 게시할 때는 콘솔 대신 아래 명령을 사용합니다. 로그인 정보나 인증 코드를 공유하지 마세요.

```sh
npx firebase-tools@16.0.1 login
npx firebase-tools@16.0.1 deploy --only firestore:rules --project babpick-549c6
```

5. 규칙 게시 후 사이트를 배포합니다. 일반 브라우저에서 실제 Google 계정으로 로그인하고 오늘 점심을 기록합니다. 다른 기기의 같은 계정에서 닉네임과 기록을 확인한 뒤 로그아웃하면 이 브라우저의 비회원 기록이 보여야 합니다. 모바일에서는 오른쪽 위 사람 모양 버튼을 사용합니다.

웹 앱의 공개 설정은 `src/firebaseAuth.mjs`에 있습니다. 서비스 계정 키, OAuth 클라이언트 보안 비밀번호, Firebase Hosting, Firebase Analytics는 필요하지 않습니다. 기존 GA4 동의는 로그인과 독립적이며 앱에서 UID, 이메일, 이름을 통계 이벤트에 넣지 않습니다.

## 기록의 범위

- 비회원 기록, 추천 피드백, 오늘 제외한 메뉴, 위치는 브라우저에만 남습니다. 로그인 시 내 메뉴 이력과 닉네임만 구독하고 로그아웃 시 구독을 해제합니다. 위치는 점심 DB에 넣지 않습니다.
- `users/{uid}`에는 닉네임과 버전, `users/{uid}/meals/{YYYY-MM-DD}`에는 메뉴 ID·이름·분류, 입력한 식당명, 지갑·상황 조건, 선택 시각, 기록 방식, 버전을 저장합니다. 컬렉션을 미리 만들 필요는 없습니다.
- 한 날짜에 한 건만 저장합니다. 수정·삭제·되돌리기 전에 화면의 버전과 서버 버전을 비교합니다. 서버 확인 전에는 저장 성공으로 표시하지 않습니다. 오프라인에서는 추천만 계속하고 재연결 후 저장을 다시 시도하세요.
- 비회원과 기존 로컬 회원 기록은 자동 업로드하지 않습니다. 설정에서 각 가져오기를 누르면 빈 날짜의 메뉴만 복사합니다. 원본, 기존 서버 기록은 그대로 두고 식당·위치·프로필·선택 조건은 가져오지 않습니다.
- 초기 접속 시 해당 계정의 모든 날짜를 읽어 달력과 CSV에 사용합니다. 기록이 많아지면 Firestore 사용량을 확인하고 월별 조회를 검토하세요.

## 운영 회원을 만들지 않고 테스트하기

Java 25 이상을 준비하고 프로젝트 루트에서 아래 명령을 각각 별도 터미널에 실행합니다. 개발 모드에서만 `VITE_USE_AUTH_EMULATOR`를 인식하며 인증과 DB를 함께 데모 서버로 연결합니다.

```sh
npx firebase-tools@16.0.1 emulators:start --only auth,firestore --project demo-babpick
```

```sh
VITE_USE_AUTH_EMULATOR=true npm run dev -- --host 127.0.0.1 --port 5188 --strictPort
```

1. 에뮬레이터 실행 중 `npm run test:firestore`로 계정 격리, 필드 제한, 동시 편집 및 가져오기를 검증합니다. 일반 `npm test`는 에뮬레이터 없이 실행됩니다.
2. 로컬 페이지 하단의 에뮬레이터 표시를 확인하고 비회원으로 메뉴를 결정합니다.
3. 로그인 팝업에서 Add new account → Auto-generate user information으로 가상 계정을 만듭니다. 실제 인증 정보는 넣지 않습니다.
4. 비회원 기록을 가져온 후 같은 날짜에 다른 메뉴를 결정합니다. 새로고침 후 회원 메뉴, 로그아웃 후 원래 비회원 메뉴가 보이는지 확인합니다. 다른 포트에서도 같은 가상 계정으로 로그인해 실시간 변경을 확인할 수 있습니다.

[Google 로그인 공식 문서](https://firebase.google.com/docs/auth/web/google-signin?hl=ko) · [인증 에뮬레이터 문서](https://firebase.google.com/docs/emulator-suite/connect_auth?hl=ko)
