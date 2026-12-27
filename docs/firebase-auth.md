# 밥픽 Google 로그인

배포는 기존 GitHub Pages를 사용합니다. Firebase는 인증만 처리합니다.

## 운영 설정

1. [BabPick 인증](https://console.firebase.google.com/project/babpick-549c6/authentication/providers)에서 시작하기 → 로그인 방법 → Google을 선택합니다. 사용 설정을 켜고 프로젝트 지원 이메일을 선택한 뒤 저장합니다.
2. Authentication → 설정 → 승인된 도메인에 `woozy-a.github.io`를 추가합니다. 프로토콜과 `/lunch-picker/` 경로는 넣지 않습니다.
3. 배포한 뒤 일반 브라우저에서 로그인 → Google 계정으로 로그인 → 새로고침 → 로그아웃을 확인합니다. 모바일에서는 오른쪽 위 사람 모양 버튼을 사용합니다. 실제 로그인 후 Firebase Authentication → 사용자에서 계정을 확인할 수 있습니다.

웹 앱의 공개 설정은 `src/firebaseAuth.mjs`에 있습니다. 서비스 계정 키, OAuth 클라이언트 보안 비밀번호는 사용하지 않습니다. Firebase Hosting, Analytics, Firestore는 필요하지 않습니다. 기존 GA4 동의는 로그인과 독립적이며 앱에서 UID, 이메일, 이름을 통계 이벤트에 넣지 않습니다.

## 기록의 범위

- 기존 비회원 데이터는 그대로 둡니다. 로그인한 사용자의 점심 기록, 닉네임, 추천 피드백과 오늘 제외한 메뉴는 Firebase UID별로 브라우저에 저장합니다.
- 계정 설정에서 직접 가져오기를 누르면 비어 있는 날짜의 비회원 메뉴만 복사합니다. 이름, 식당, 위치, 선택 조건 등 개인 설정은 복사하지 않습니다. 원래 기록은 비회원으로 계속 볼 수 있습니다.
- 로그아웃은 계정 기록을 삭제하지 않습니다. 브라우저 데이터를 지우면 기록은 사라지고 다른 기기에 자동으로 복원되지 않습니다. 공용 기기에서는 주의하세요. 로컬 저장소의 구분은 서버 접근 제어나 암호화가 아닙니다.
- 기기 간 동기화는 별도 작업입니다. Firestore를 도입하기 전에 사용자 본인만 읽고 쓸 수 있는 규칙과 계정 간 접근 차단 테스트가 필요합니다.

## 운영 회원을 만들지 않고 테스트하기

두 터미널에서 각각 실행합니다. 개발 모드만 `VITE_USE_AUTH_EMULATOR`를 인식합니다.

```sh
npx firebase-tools@16.0.1 emulators:start --only auth --project demo-babpick --config docs/auth-emulator.json
```

```sh
VITE_USE_AUTH_EMULATOR=true npm run dev -- --host 127.0.0.1 --port 5187 --strictPort
```

1. 로컬 페이지 하단의 에뮬레이터 표시를 확인하고 비회원으로 메뉴를 결정합니다.
2. 로그인 팝업에서 Add new account → Auto-generate user information으로 가상 계정을 만듭니다. 실제 인증 정보는 넣지 않습니다.
3. 비회원 기록을 가져온 후 같은 날짜에 다른 메뉴를 결정합니다. 새로고침 후 회원 메뉴, 로그아웃 후 원래 비회원 메뉴가 보이는지 확인합니다.
4. 다시 로그인을 누른 후 팝업을 닫아도 비회원 기록을 유지하며 재시도할 수 있어야 합니다.

[Google 로그인 공식 문서](https://firebase.google.com/docs/auth/web/google-signin?hl=ko) · [인증 에뮬레이터 문서](https://firebase.google.com/docs/emulator-suite/connect_auth?hl=ko)
