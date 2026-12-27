# 밥픽 검색 및 통계 연결

대표 주소: [https://woozy-a.github.io/lunch-picker/](https://woozy-a.github.io/lunch-picker/). 별도 DB 없이 검색 노출과 메뉴 선택을 따로 살펴봅니다. 검색용 HTML과 [사이트맵](https://woozy-a.github.io/lunch-picker/sitemap.xml)은 계정 없이도 제공됩니다. Google 소유 확인 태그는 Vite가 기본으로 넣으며, 통계는 측정 ID 설정과 방문자 동의가 필요합니다.

## 1. Google 검색 노출

1. [Search Console](https://search.google.com/search-console/welcome)에 로그인합니다. **URL 접두사** 속성에 `https://woozy-a.github.io/lunch-picker/`를 넣습니다. 끝의 슬래시까지 포함합니다.
2. 다른 확인 방법에서 **HTML 태그**를 선택합니다. `content` 값이 `vite.config.mjs`의 기본값과 같으면 추가 설정은 필요 없습니다. 별도 배포 변수를 지정하면 기본값을 대체합니다.
3. 배포가 완료되면 **확인**을 누릅니다. 소유권 유지를 위해 태그를 지우지 않습니다.
4. **Sitemaps**에서 `sitemap.xml`을 제출하고, **URL 검사**에 대표 주소를 넣어 색인 생성을 요청합니다. 검색 결과 반영은 보장되지 않으며 즉시 나타나지 않을 수 있습니다.
5. **실적 → 검색 결과**에서 검색어, 노출 수, 클릭 수를 확인합니다. 검색 유입만 집계하므로 사이트 전체 방문 수와는 다릅니다.

공식 안내: [URL 접두사](https://support.google.com/webmasters/answer/34592?hl=ko), [소유 확인](https://support.google.com/webmasters/answer/9008080?hl=ko), [사이트맵 제출](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap?hl=ko).

## 2. 방문과 메뉴 선택

1. [Google 애널리틱스](https://analytics.google.com/)에서 밥픽 속성을 만들고 시간대를 대한민국으로 정합니다. **데이터 스트림 → 웹**에서 `https://`를 선택하고 `woozy-a.github.io/lunch-picker/`를 입력합니다.
2. **향상된 측정**은 꺼 주세요. 자동 폼·외부 링크 측정 없이 밥픽에서 정한 이벤트를 사용합니다. [웹 스트림의 측정 ID](https://support.google.com/analytics/answer/9539598?hl=ko) 중 `G-`로 시작하는 값만 배포 설정에 넣습니다.
3. **관리 → 맞춤 정의**에서 [이벤트 범위 맞춤 측정기준](https://support.google.com/analytics/answer/14239696?hl=ko)을 만듭니다. 우선 표시 이름은 ‘메뉴명’, 이벤트 매개변수는 `menu_name`입니다. 결정 변경을 구분하려면 `decision_type`, 조건별 분석에는 `filter_option`, `filter_source`도 각각 등록합니다. `reroll_count`는 숫자이므로 맞춤 측정항목으로 등록합니다.
4. 배포한 뒤 밥픽 하단 **이용 통계 설정 → 통계 허용**을 선택하고 메뉴를 돌려 봅니다. **보고서 → 실시간**에서 방문과 이벤트를 확인합니다. 집계된 통계는 **탐색 → 자유 형식**에서 행 ‘메뉴명’, 값 ‘이벤트 수’, 필터 ‘이벤트 이름 = menu_decision’으로 내림차순 정렬합니다.

| 이벤트 | 의미 |
| --- | --- |
| `menu_shown` | 메인 추천 메뉴 표시. 아래 대안 목록은 제외 |
| `menu_reroll` / `menu_reject` | 다른 메뉴 / 오늘은 아님 버튼을 누를 때 기존 메뉴 |
| `menu_decision` | 결정 버튼으로 저장 성공. 당일 첫 저장은 `first`, 교체는 `change`. 동일 메뉴 연속 저장 제외 |
| `nearby_search` | 근처 검색 버튼 클릭. 식당 방문·결제 여부가 아님 |
| `filter_applied` / `filter_option` | 조건 적용 경로와 선택한 항목별 횟수 |

메뉴별 선택 횟수는 실제 식사 인원이나 최종 점심 기록과 다릅니다. 되돌리기·직접 입력은 보내지 않습니다. 다시 뽑기 횟수는 동의한 현재 페이지에서 직전 결정 이후 누른 횟수입니다. 동의한 브라우저만 집계되며 과거 방문은 소급되지 않습니다.

통계는 공개 주소에서만 동작합니다. 동의 전에는 Google 태그를 로드하지 않습니다. 동의하면 Google Analytics가 쿠키를 사용하며 하단에서 거절로 변경할 수 있습니다. 광고 기능은 끄고 앱 이벤트에 닉네임, GPS 좌표, 식당명, 직접 입력한 메뉴, URL 검색 매개변수를 넣지 않습니다. 개인 점심 기록과 통계 동의 설정은 브라우저에 저장합니다.

## 배포 설정

[GitHub Actions 변수](https://github.com/woozy-A/lunch-picker/settings/variables/actions)에 아래 공개 값만 등록합니다. 각각 따로 설정할 수 있습니다. 비밀번호, 로그인 인증번호, API 비밀키는 필요 없습니다.

| 저장소 변수 이름 | 값 |
| --- | --- |
| `GOOGLE_SITE_VERIFICATION` | 선택 사항. 비어 있으면 기본 태그 사용, 지정하면 해당 content 값으로 교체 |
| `VITE_GA_MEASUREMENT_ID` | GA4 웹 스트림의 G- 측정 ID |

변수를 바꾼 뒤 [Deploy Babpick to GitHub Pages](https://github.com/woozy-A/lunch-picker/actions/workflows/deploy-pages.yml)에서 **Run workflow → main**으로 새 배포를 실행합니다. 변수를 저장만 하면 이미 게시된 HTML과 JS는 바뀌지 않습니다. 측정 ID를 제거하고 재배포하면 새로 여는 페이지의 통계 기능은 꺼집니다.

## 3. 네이버

[네이버 서치어드바이저](https://searchadvisor.naver.com/)의 [관리 대상은 호스트 단위](https://help.naver.com/service/30010/contents/17587?lang=ko&osType=PC)입니다. 밥픽의 하위 경로가 아닌 `https://woozy-a.github.io/`에 소유 확인 파일이나 HTML 태그를 제공해야 합니다. 현재 루트는 404라서 호스트용 GitHub Pages를 별도로 준비해야 합니다. 밥픽이나 WoozyLab 주소를 옮길 필요는 없습니다. [등록 없이도 네이버에서 수집은 가능합니다](https://searchadvisor.naver.com/guide/faq-start-register).
