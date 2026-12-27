import MenuPhoto from "./MenuPhoto.jsx";
import googleIcon from "./google-signin.svg";
import { useLunchSync } from "./useLunchSync.js";
import { createLunchAnalytics } from "./analytics.mjs";
import { RefreshCw, ChevronLeft, ChevronRight, Download, Check, MapPin, SlidersHorizontal, CircleUserRound, Soup, X, Undo2, Trash2, Ban, Info, RotateCcw, Flame, Leaf, UserRound, Utensils, Wallet, CookingPot, UsersRound, LogOut } from "lucide-react";
import {
  findRecordedMenu,
  getAvailableCandidates,
  getSimilarMenus,
  getCandidateMenus as buildCandidateMenus,
  getMenuBudgetTag,
  hasActiveFilters,
  hasTag,
  isColdMenu,
  isFastMenu,
  isLunchRecommendationEnabled,
  lunchChoiceId,
  lunchChoiceName,
  matchesBudgetFilter,
  pickRecommendation,
  recordedChoiceId,
  scoreMenu as calculateMenuScore,
} from "./recommendationEngine.mjs";

(function attachApp(global) {
  const app = (global.LunchApp = global.LunchApp || {});
  const { FilterModal, ResultList, DetailModal } = app;
  const analytics = createLunchAnalytics(global, import.meta.env.PROD ? import.meta.env.VITE_GA_MEASUREMENT_ID : "");

  const DEFAULT_FILTERS = {
    categories: [],
    moods: [],
    budget: "상관없음",
  };

  const MOOD_OPTIONS = [
    { key: "classic", label: "직장인 단골" },
    { key: "noTime", label: "시간 없음" },
    { key: "hangover", label: "해장 필요" },
    { key: "solo", label: "혼밥" },
    { key: "team", label: "팀점심" },
    { key: "comfort", label: "속 편하게" },
    { key: "spicy", label: "매운 걸로" },
    { key: "soup", label: "국물 필요" },
    { key: "safe", label: "실패 금지" },
    { key: "meeting", label: "미팅 전" },
    { key: "diet", label: "다이어트" },
    { key: "sleepy", label: "입맛 깨우기" },
    { key: "rainy", label: "비 오는 날" },
  ];

  const PRESET_OPTIONS = [
    { id: "classic", question: "직장인 단골", icon: Utensils },
    { id: "solo", question: "혼밥", icon: UserRound },
    { id: "spicy", question: "매콤하게", icon: Flame },
    { id: "soup", question: "국물 한 그릇", icon: CookingPot },
    { id: "diet", question: "가볍게", icon: Leaf },
    { id: "team", question: "팀 점심", icon: UsersRound },
    { id: "budget", question: "월급 전", icon: Wallet },
  ];

  const LOCATION_ANCHORS = [
    { name: "여의도", latitude: 37.5219, longitude: 126.9246 },
    { name: "강남역", latitude: 37.4979, longitude: 127.0276 },
    { name: "판교", latitude: 37.3948, longitude: 127.1112 },
    { name: "종로", latitude: 37.5704, longitude: 126.9827 },
    { name: "광화문", latitude: 37.5725, longitude: 126.9769 },
    { name: "홍대입구", latitude: 37.5572, longitude: 126.9245 },
    { name: "성수", latitude: 37.5446, longitude: 127.0557 },
    { name: "잠실", latitude: 37.5133, longitude: 127.1002 },
    { name: "가산디지털단지", latitude: 37.4816, longitude: 126.8826 },
    { name: "구로디지털단지", latitude: 37.4853, longitude: 126.9015 },
  ];

  const MENU_CATCHPHRASES = {
    김치찌개: "푹 익은 김치에 돼지고기 한 점. 국물은 흰밥에 자작하게 비벼 드세요.",
    된장찌개: "애호박과 두부를 큼직하게 썰어 넣고 된장으로 구수하게 끓인 뚝배기예요.",
    순두부찌개: "보글보글 끓을 때 달걀 하나 톡. 몽글한 순두부와 얼큰한 국물을 한 숟갈에 떠 보세요.",
    부대찌개: "김치와 햄을 넣고 끓인 국물에 라면 사리까지. 면부터 건져 나눠 먹기 좋아요.",
    제육볶음: "매콤하게 볶은 돼지고기를 상추에 한 쌈. 남은 양념엔 밥을 비벼 보세요.",
    불고기덮밥: "얇게 썬 소고기와 양파를 달큰하게 볶아 밥 위에 올렸어요.",
    비빔밥: "나물은 듬뿍, 참기름은 한 바퀴. 고추장은 입맛에 맞게 조금씩 풀어 보세요.",
    돌솥비빔밥: "바닥에 밥을 살짝 눌러 두세요. 마지막에 긁어 먹는 누룽지가 별미예요.",
    보쌈정식: "부드러운 수육에 아삭한 보쌈김치를 한 장씩 걸쳐 먹는 한 상.",
    백반정식: "갓 지은 밥에 따끈한 국, 그날그날 바뀌는 반찬을 조금씩 맛보는 재미가 있어요.",
    감자탕: "등뼈에 붙은 살을 발라 먹고, 마지막엔 남은 국물에 김가루를 넣고 밥을 볶아요.",
    생선구이: "노릇하게 구운 껍질 밑에 촉촉한 흰 살. 갓 지은 밥에 한 점 올려 보세요.",
    떡갈비정식: "달짝지근하게 양념한 고기를 도톰하게 빚어 숯불에 구운 한 상이에요.",
    쌈밥정식: "깻잎과 상추를 겹치고 고기 한 점, 밥 한 술, 쌈장 조금을 올려요.",
    우렁쌈밥: "쌈 채소 위에 밥을 놓고 쫄깃한 우렁이 든 강된장을 얹어 한입에 쏙.",
    순대국밥: "뚝배기 가득 순대와 고기, 송송 썬 대파. 들깻가루를 한 술 더하면 한결 고소해요.",
    칼국수: "따끈한 육수에 넓적하게 썬 면을 말았어요. 갓 버무린 겉절이와 잘 어울려요.",
    돈카츠정식: "바삭한 빵가루 속에 두툼한 돼지고기. 첫 조각은 소금에 살짝 찍어 보세요.",
    김밥: "참기름 바른 김에 달걀과 단무지, 채소를 꼭꼭 말았어요. 끝 조각은 먼저 드세요.",
    짜장면: "면에 춘장을 고루 비벼 한 젓가락. 중간중간 새콤한 단무지를 곁들이세요.",
    간짜장: "아삭한 양파와 춘장을 센 불에 볶아 면과 따로 내요. 먹기 직전에 쓱 비벼 보세요.",
    짬뽕: "센 불에 볶은 채소와 해물로 맛을 낸 얼큰한 국물. 면발에도 불향이 배어 있어요.",
    잡탕밥: "새우와 오징어, 청경채를 걸쭉한 소스에 볶아 밥에 곁들여요.",
    우동: "탱글탱글한 면과 맑은 가쓰오 육수. 쪽파와 유부를 건져 먹는 맛도 좋아요.",
    햄치즈샌드위치: "폭신한 빵 사이에 짭조름한 햄, 치즈와 아삭한 채소를 차곡차곡 쌓았어요.",
    편의점도시락: "밥에 고기 반찬, 달걀말이까지 한 팩에. 멀리 나가기 어려운 날에 좋아요.",
    치킨마요덮밥: "잘게 썬 치킨과 달걀지단 위에 마요네즈와 달큰한 간장 소스를 둘렀어요.",
    참치마요덮밥: "잘게 풀어낸 참치와 마요네즈를 따뜻한 밥에 살살 섞고 김가루를 솔솔.",
    불닭마요덮밥: "화끈한 닭고기에 고소한 마요네즈를 둘러 밥과 함께 비벼요.",
    리조또: "크림이 밴 쌀알에 버섯 향이 은근하게 남아요. 따뜻할 때 한 숟갈씩 떠 드세요.",
    라면: "꼬불꼬불한 면에 달걀과 대파를 넣고 양은 냄비에 끓였어요. 곁에는 잘 익은 김치.",
    국물떡볶이: "달큰하고 매콤한 국물에 말랑한 떡과 어묵을 푹 담가 숟가락으로 떠먹어요.",
    더블치즈버거: "구운 패티 두 장 사이로 녹아든 치즈. 새콤한 피클이 한입마다 씹혀요.",
    닭가슴살포케: "한입 크기로 썬 닭가슴살과 채소, 곡물을 원하는 만큼 섞어 먹는 한 그릇.",
    한우구이정식: "불판에서 갓 구운 한우를 소금에 살짝 찍고, 밥과 반찬을 곁들이는 한 상.",
    장어덮밥: "간장 양념을 발라 구운 장어와 밥에 생강채를 곁들이면 끝맛이 깔끔해요.",
    대게정식: "다리마다 찬 달큼한 대게 살을 발라 먹고, 게딱지에 밥을 비벼 마무리해요.",
  };

  function getDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function shiftDateKey(offsetDays) {
    const date = new Date();
    date.setDate(date.getDate() + offsetDays);
    return getDateKey(date);
  }

  function getHistoryDateLabel(record) {
    const dateKey = getRecordDateKey(record);
    if (dateKey === getDateKey()) return "오늘";
    if (dateKey === shiftDateKey(-1)) return "어제";
    if (dateKey === shiftDateKey(-2)) return "그제";
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey.slice(5).replace("-", ".");
    return "기록";
  }

  function getRecordDateKey(record) {
    return record.date || (record.decidedAt ? getDateKey(new Date(record.decidedAt)) : "");
  }

  function parseDateKey(dateKey) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function getDayOffsetFromToday(dateKey) {
    const targetDate = parseDateKey(dateKey);
    if (!targetDate) return null;
    const today = parseDateKey(getDateKey());
    return Math.round((today.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24));
  }

  function getHistoryOffsetLabel(record) {
    const offset = getDayOffsetFromToday(getRecordDateKey(record));
    if (offset === 1) return "1일 전";
    if (offset === 2) return "2일 전";
    return getHistoryDateLabel(record);
  }

  function formatHistoryTime(record) {
    if (!record.decidedAt) return record.category || "";
    return new Intl.DateTimeFormat("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(record.decidedAt));
  }

  function getRecentAvoidRecords(history = []) {
    const seenOffsets = new Set();
    return history.filter((record) => {
      const offset = getDayOffsetFromToday(getRecordDateKey(record));
      if (offset !== 1 && offset !== 2) return false;
      if (seenOffsets.has(offset)) return false;
      seenOffsets.add(offset);
      return true;
    });
  }

  function getRecentMealIds(history, menus) {
    const recentKeys = new Set([getDateKey(), shiftDateKey(-1), shiftDateKey(-2)]);
    return history
      .filter((record) => recentKeys.has(getRecordDateKey(record)))
      .map((record) => recordedChoiceId(record, menus))
      .filter(Boolean);
  }

  function buildHistoryCalendar(history = [], cursorDate = new Date()) {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const recordsByDate = new Map();

    history.forEach((record) => {
      const dateKey = getRecordDateKey(record);
      const date = parseDateKey(dateKey);
      if (!date || date.getFullYear() !== year || date.getMonth() !== month) return;
      recordsByDate.set(dateKey, [...(recordsByDate.get(dateKey) || []), record]);
    });

    const cells = Array.from({ length: firstDay.getDay() }, () => null);
    for (let day = 1; day <= lastDay.getDate(); day += 1) {
      const dateKey = getDateKey(new Date(year, month, day));
      const records = recordsByDate.get(dateKey) || [];
      cells.push({
        dateKey,
        day,
        records,
        isToday: dateKey === getDateKey(),
      });
    }

    return {
      title: `${year}년 ${month + 1}월`,
      year,
      month,
      cells,
    };
  }

  function shiftMonth(date, offset) {
    return new Date(date.getFullYear(), date.getMonth() + offset, 1);
  }

  function formatDateKey(dateKey) {
    const date = parseDateKey(dateKey);
    if (!date) return "날짜 선택";
    return new Intl.DateTimeFormat("ko-KR", {
      month: "long",
      day: "numeric",
      weekday: "short",
    }).format(date);
  }

  function escapeCsv(value) {
    const text = value == null ? "" : String(value);
    if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getMoodLabel(key) {
    return MOOD_OPTIONS.find((mood) => mood.key === key)?.label || key;
  }

  function getActiveLabels(filters) {
    const labels = [];
    labels.push(...filters.categories);
    labels.push(...filters.moods.map(getMoodLabel));
    if (filters.budget !== "상관없음") labels.push(filters.budget);
    return labels;
  }

  function getDistanceKm(left, right) {
    const earthRadiusKm = 6371;
    const toRadians = (value) => (value * Math.PI) / 180;
    const latDistance = toRadians(right.latitude - left.latitude);
    const lngDistance = toRadians(right.longitude - left.longitude);
    const a =
      Math.sin(latDistance / 2) * Math.sin(latDistance / 2) +
      Math.cos(toRadians(left.latitude)) *
        Math.cos(toRadians(right.latitude)) *
        Math.sin(lngDistance / 2) *
        Math.sin(lngDistance / 2);
    return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function getApproxLocationLabel(location) {
    if (!location?.latitude || !location?.longitude) return "";
    const current = { latitude: location.latitude, longitude: location.longitude };
    const nearest = LOCATION_ANCHORS.map((anchor) => ({
      ...anchor,
      distanceKm: getDistanceKm(current, anchor),
    })).sort((a, b) => a.distanceKm - b.distanceKm)[0];

    if (nearest?.distanceKm <= 2.8) return `${nearest.name} 근처`;
    if (location.latitude >= 37.41 && location.latitude <= 37.71 && location.longitude >= 126.76 && location.longitude <= 127.19) {
      return "서울 현재 위치";
    }
    return "현재 위치";
  }

  function getProfileLocationLabel(profile) {
    if (!profile?.location) return "";
    return profile.locationLabel || "현재 위치";
  }

  function getMenuSearchUrl(menu, profile) {
    const query = encodeURIComponent(menu.searchName || menu.name);
    const location = profile?.location;
    if (location?.latitude && location?.longitude) {
      return `https://map.naver.com/p/search/${query}?c=${location.longitude},${location.latitude},15,0,0,0,dh`;
    }
    return `https://map.naver.com/p/search/${query}`;
  }

  function getFeedbackAdjustment(feedback) {
    if (!feedback?.verdict) return 0;

    const updatedAt = feedback.updatedAt ? new Date(feedback.updatedAt) : null;
    const ageDays = updatedAt ? (Date.now() - updatedAt.getTime()) / (1000 * 60 * 60 * 24) : 99;
    if (feedback.verdict === "rejected") {
      if (ageDays <= 1) return -160;
      if (ageDays <= 7) return -90 * (1 - ageDays / 7);
      return -12;
    }
    if (feedback.verdict === "accepted") {
      if (ageDays <= 1) return 24;
      if (ageDays <= 7) return 10;
      return 3;
    }
    return 0;
  }

  function getMenuNameSizeClass(name) {
    const length = [...(name || "")].length;
    if (length >= 8) return "is-tight";
    if (length >= 6) return "is-compact";
    return "";
  }

  function getMenuCatchphrase(menu) {
    if (!menu) return "";
    return MENU_CATCHPHRASES[menu.exampleName || menu.name] || menu.description || `${menu.name}, 오늘 점심 후보로 충분합니다.`;
  }

  function getDisplayKeywords(menu) {
    const prefers = (mood) => !menu.blockedMoods.includes(mood) && !menu.avoidMoods.includes(mood);
    const traits = [
      menu.spiceLevel >= 2 && prefers("spicy") && "매콤함",
      menu.soupLevel >= 1 && prefers("soup") && (isColdMenu(menu) ? "시원한 국물" : "따뜻한 국물"),
      menu.soloFit >= 4 && prefers("solo") && (menu.teamFit < 4 || menu.soloFit > menu.teamFit) && "혼밥",
      menu.teamFit >= 4 && prefers("team") && "여럿이 함께",
      menu.heaviness >= 2 ? "든든함" : "가벼움",
      isFastMenu(menu) && prefers("noTime") && "빠른 한 끼",
    ].filter(Boolean);
    return traits.slice(0, 3);
  }

  function buildReason(menu, filters) {
    if (!menu) return "";

    if (filters.moods.length === 1 && filters.moods.includes("classic")) return "직장인 점심 설문과 주문 사례를 참고해 고른 단골 메뉴예요.";
    if (!hasActiveFilters(filters)) {
      return "지금은 조건이 없어 넓게 섞은 랜덤 추천입니다. 오늘 상태를 넣으면 그 조건에 맞춰 더 분명하게 고릅니다.";
    }

    if (filters.budget === "월급 전" && matchesBudgetFilter(menu, "월급 전")) {
      return "월급 전이라 가격 부담이 적은 메뉴로 골랐어요.";
    }
    if (filters.budget === "월급날" && matchesBudgetFilter(menu, "월급날")) {
      return "월급날에는 너무 아끼지 말고 점심 만족도도 같이 봤습니다.";
    }
    if (filters.budget === "법카" && matchesBudgetFilter(menu, "법카")) {
      return "법카로 먹기 좋은 메뉴 중에서 평소보다 확실한 선택을 우선했습니다.";
    }
    if (filters.moods.includes("diet") && (menu.healthy || menu.category === "건강식" || menu.heaviness <= 1)) {
      return "다이어트 상태라 가볍고 부담 적은 메뉴를 우선했습니다.";
    }
    if (filters.moods.includes("noTime") && isFastMenu(menu)) {
      return "시간이 없을 때도 빨리 먹고 돌아오기 좋은 메뉴입니다.";
    }
    if (filters.moods.includes("hangover") && menu.hangoverFit >= 3) {
      return "해장에 맞는 국물감과 속을 풀어주는 든든함을 우선했습니다.";
    }
    if (filters.moods.includes("soup") && menu.soupLevel >= 1) {
      return isColdMenu(menu)
        ? "국물이 필요한 상태라 시원한 육수까지 포함해 골랐습니다."
        : "국물이 필요한 상태라 따뜻하게 떠먹을 수 있는 쪽으로 골랐습니다.";
    }
    if (filters.moods.includes("spicy") && menu.spiceLevel >= 2) {
      return "매운 걸로 고른 만큼 확실히 자극 있는 메뉴만 후보에 남겼습니다.";
    }
    if (filters.moods.includes("team") && menu.teamFit >= 3) {
      return "여럿이 함께 먹기 좋은 메뉴예요.";
    }
    if (filters.moods.includes("meeting") && menu.meetingSafe >= 3) {
      return "미팅 전에는 냄새와 부담을 줄이는 쪽이 이깁니다.";
    }
    if (filters.moods.includes("rainy") && (menu.soupLevel >= 1 || hasTag(menu, ["noodle"]))) {
      return isColdMenu(menu)
        ? "비 오는 날 조건에서도 지금 선택한 계열 안에서 국물 있는 메뉴를 골랐습니다."
        : "비 오는 날에는 따뜻한 쪽으로 마음이 기웁니다.";
    }
    if (filters.moods.includes("sleepy") && (menu.spiceLevel >= 2 || hasTag(menu, ["curry", "fresh"]))) {
      return "입맛이 죽었을 때도 한 숟갈 뜨기 좋은 자극과 향을 우선했습니다.";
    }
    if (filters.moods.includes("solo") && menu.soloFit >= 3) {
      return "혼자 조용히 먹고 돌아오기 좋은 선택입니다.";
    }
    if (filters.moods.includes("comfort") && menu.spiceLevel <= 1 && menu.heaviness <= 2) {
      return "속을 괴롭히지 않고 오후 업무로 복귀하기 좋습니다.";
    }
    if (getMenuBudgetTag(menu) === "가볍게") return "가격 부담이 적은 편이라 가볍게 한 끼 먹기 좋아요.";
    if (menu.spicy) return "입맛을 깨우는 쪽으로 결론 냈습니다.";
    return getMenuCatchphrase(menu);
  }

  function PresetStrip({ presets, onSelect, filters }) {
    const rowRef = React.useRef(null);
    const [edges, setEdges] = React.useState({ left: false, right: false });
    React.useEffect(() => {
      const row = rowRef.current;
      const update = () => setEdges({ left: row.scrollLeft > 1, right: row.scrollLeft + row.clientWidth < row.scrollWidth - 1 });
      const observer = new ResizeObserver(update);
      observer.observe(row);
      row.addEventListener("scroll", update);
      update();
      return () => { observer.disconnect(); row.removeEventListener("scroll", update); };
    }, [presets]);
    function move(direction) {
      rowRef.current.scrollBy({ left: direction * rowRef.current.clientWidth,
        behavior: global.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
    return (
      <div className="preset-scroll-box">
        <div className="chip-row preset-row" ref={rowRef} id="lunch-presets" aria-label="추천 프리셋">
          {presets.map(({ id, question, icon: Icon }) => (
            <button className="preset-chip" key={id} onClick={() => onSelect(id)}
              aria-pressed={id === "budget" ? filters.budget === "월급 전" : filters.moods.includes(id)}>
              <Icon size={16} aria-hidden="true" />{question}
            </button>
          ))}
        </div>
        <div className="preset-controls" hidden={!edges.left && !edges.right}>
          <button className="icon-button" title="이전 프리셋" aria-label="이전 프리셋" aria-controls="lunch-presets" disabled={!edges.left} onClick={() => move(-1)}><ChevronLeft size={18} /></button>
          <button className="icon-button" title="다음 프리셋" aria-label="다음 프리셋" aria-controls="lunch-presets" disabled={!edges.right} onClick={() => move(1)}><ChevronRight size={18} /></button>
        </div>
      </div>
    );
  }

  function SyncNotice({ sync }) {
    if (!sync.message && !sync.saving) return null;
    return (
      <div className="sync-notice" role="status">
        <span>{sync.message || "점심로그에 저장 중…"}</span>
        {sync.status === "ready" && sync.message && (
          <button className="icon-button" type="button" onClick={sync.dismiss} aria-label="동기화 알림 닫기"><X size={16} /></button>
        )}
        {["denied", "offline", "error"].includes(sync.status) && !sync.saving && (
          <button type="button" className="text-btn" onClick={sync.retry}>다시 연결</button>
        )}
      </div>
    );
  }

  function ProfileModal({ profile, account, sync, onToggleAccount, imports, onImport, promptContext = "", onSave, onClose }) {
    const [nicknameDraft, setNicknameDraft] = React.useState(null);
    const nickname = nicknameDraft?.text ?? profile?.nickname ?? "";
    const stale = nicknameDraft && nicknameDraft.version !== sync.profile?.version;
    const isAfterDecision = promptContext === "afterDecision";
    const modalRef = app.modal.useModalFocus({ onClose });

    function submitProfile(nextNickname = nickname) {
      onSave({
        nickname: nextNickname.trim(),
        location: profile?.location || null,
        locationLabel: getProfileLocationLabel(profile),
      }, sync.profile?.version);
    }

    return (
      <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
        <section
          ref={modalRef}
          className="modal profile-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-title"
          tabIndex="-1"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <header className="modal-head">
            <div>
              <h2 id="profile-title">{isAfterDecision ? "점심로그 이름 정하기" : "내 점심 기록 설정"}</h2>
              <p className="muted small">
                {isAfterDecision
                  ? "방금 고른 메뉴는 저장됐어요. 이름을 정해두면 내 점심로그가 더 알아보기 쉬워집니다."
                  : "닉네임은 내 기록에만 씁니다. 위치는 근처 식당을 찾을 때만 확인합니다."}
              </p>
            </div>
            <button className="close-btn" type="button" onClick={onClose} aria-label="닫기">
              <X size={20} aria-hidden="true" />
            </button>
          </header>

          <div className="modal-body">
            <section className="account-access" aria-label="Google 계정">
              {account.user ? (
                <div className="account-row">
                  <div>
                    <strong>{account.user.name || "Google 계정"}</strong>
                    <p className="muted small">{account.user.email}</p>
                  </div>
                  <button className="btn" type="button" disabled={account.busy || sync.saving} onClick={onToggleAccount}>
                    <LogOut size={16} aria-hidden="true" />{account.busy ? "로그아웃 중" : "로그아웃"}
                  </button>
                </div>
              ) : (
                <button className="btn google-login" type="button" disabled={account.busy || account.unavailable} onClick={onToggleAccount}>
                  <img src={googleIcon} width="20" height="20" alt="" />
                  {account.busy ? "로그인 중…" : "Google 계정으로 로그인"}
                </button>
              )}
              {account.error && <p className="account-error" role="alert">{account.error}</p>}
              <p className="muted small">
                {account.user ? "닉네임과 점심 기록은 같은 Google 계정으로 동기화해요. 현재 위치는 이 기기에만 남아요." : "로그인하면 닉네임과 점심 기록을 다른 기기에서도 볼 수 있어요. 비회원 기록은 이 브라우저에만 남아요."}
              </p>
              <SyncNotice sync={sync} />
              {imports.length > 0 && (
                <div className="guest-import">
                  <p className="muted small">내 기록이 맞다면 빈 날짜에 메뉴만 복사하세요. 식당과 위치는 제외하고 원본은 남겨둬요.</p>
                  {imports.map(({ label, source, records }) => (
                    <button key={source} type="button" className="text-btn" disabled={sync.blocked} onClick={() => onImport(records, source)}>
                      {label} {records.length}개 가져오기
                    </button>
                  ))}
                </div>
              )}
            </section>
            <label className="field-group">
              <span>닉네임</span>
              <input
                type="text"
                value={nickname}
                maxLength="16"
                placeholder="예: 창우, 점심러, 익명 미식가"
                onChange={(event) => setNicknameDraft({ text: event.target.value, version: sync.profile?.version })}
              />
            </label>
            {stale && <p role="status" className="small">다른 기기에서 닉네임을 변경했어요. <button className="text-btn" type="button" onClick={() => setNicknameDraft(null)}>최신 닉네임 불러오기</button></p>}

            <div className="location-box">
              <div>
                <span className="field-title">위치 정보</span>
                <strong>{getProfileLocationLabel(profile) || "필요할 때만 확인"}</strong>
                <p className="muted small">처음 들어올 때는 묻지 않고, 근처에서 찾기를 누를 때 브라우저 위치 권한을 요청합니다.</p>
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn" type="button" onClick={onClose}>
                {isAfterDecision ? "나중에" : "닫기"}
              </button>
              <button className="btn btn-primary" type="button" disabled={sync.blocked || Boolean(stale)} onClick={() => submitProfile()}>
                {profile ? "저장" : "닉네임 저장"}
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  function AnalyticsChoice({ consent, onChoose }) {
    const label = consent === "yes" ? "허용 중" : consent === "no" ? "꺼짐" : "선택";
    return (
      <details key={label} className="analytics-choice" open={!consent}>
        <summary>이용 통계 설정 · {label}</summary>
        <p>
          동의하면 Google Analytics가 쿠키를 사용해 방문, 메뉴 추천과 선택, 다시 뽑기, 적용한 조건, 근처 검색을 집계해요.
          스크롤, 외부 링크 클릭, 파일 다운로드 등도 자동으로 측정할 수 있어요.
          거절해도 밥픽을 그대로 쓸 수 있고, 여기서 언제든 동의를 철회할 수 있어요.
        </p>
        <div className="button-row">
          {consent !== "no" && (
            <button className="btn" type="button" onClick={() => onChoose(false)}>
              {consent === "yes" ? "통계 동의 철회" : "거절"}
            </button>
          )}
          {consent !== "yes" && (
            <button className="btn" type="button" onClick={() => onChoose(true)}>통계 허용</button>
          )}
        </div>
      </details>
    );
  }

  function App({ account }) {
    const uid = account.user?.uid;
    const sync = useLunchSync(uid);
    const previousPick = account.user?.previousPick;
    const api = React.useMemo(() => uid ? app.forAccount(uid) : app.api, [uid]);
    function getCandidateMenus(menus, filters) {
      return buildCandidateMenus(menus, filters, {
        scoreMenu: (menu) => calculateMenuScore(menu, filters, {
          feedbackAdjustment: getFeedbackAdjustment(api.getFeedback(menu.id)),
        }),
      });
    }

    const [menus, setMenus] = React.useState([]);
    const [localHistory, setLocalHistory] = React.useState(() => uid ? [] : api.getLunchHistory());
    const [localProfile, setLocalProfile] = React.useState(() => api.getProfile());
    const history = uid ? sync.history : localHistory;
    const profile = uid ? { ...localProfile, nickname: sync.profile?.nickname ?? localProfile?.nickname ?? "" } : localProfile;
    const [isProfileOpen, setIsProfileOpen] = React.useState(Boolean(previousPick));
    const [profilePromptContext, setProfilePromptContext] = React.useState("");
    const [showProfileNudge, setShowProfileNudge] = React.useState(false);
    const [filters, setFilters] = React.useState(previousPick?.filters || DEFAULT_FILTERS);
    const [draftFilters, setDraftFilters] = React.useState(DEFAULT_FILTERS);
    const [isFilterOpen, setIsFilterOpen] = React.useState(false);
    const [featured, setFeatured] = React.useState(null);
    const [outgoingPhoto, setOutgoingPhoto] = React.useState(null);
    const [recentIds, setRecentIds] = React.useState([]);
    const [skippedIds, setSkippedIds] = React.useState(() => [...new Set(api.getSkippedMenuIds().map(lunchChoiceId))]);
    const [selectedMenu, setSelectedMenu] = React.useState(null);
    const [toast, setToast] = React.useState("");
    const [feedbackVersion, setFeedbackVersion] = React.useState(0);
    const [isFindingNearby, setIsFindingNearby] = React.useState(false);
    const [nearbyStatus, setNearbyStatus] = React.useState("");
    const [restaurantPrompt, setRestaurantPrompt] = React.useState(null);
    const [restaurantName, setRestaurantName] = React.useState("");
    const [isLoading, setIsLoading] = React.useState(true);
    const [error, setError] = React.useState("");
    const [calendarCursor, setCalendarCursor] = React.useState(() => new Date());
    const [selectedCalendarDate, setSelectedCalendarDate] = React.useState(() => getDateKey());
    const [menuDraft, setMenuDraft] = React.useState(null);
    const [undoChange, setUndoChange] = React.useState(null);
    const [pendingDeleteDate, setPendingDeleteDate] = React.useState("");
    const [view, setView] = React.useState(previousPick?.view || "pick");
    const [consent, setConsent] = React.useState(analytics.readConsent);
    const resultRef = React.useRef(null);
    const currentMenuRef = React.useRef(null);
    currentMenuRef.current = featured?.id;

    const categories = React.useMemo(() => [...new Set(menus.map((menu) => menu.category))], [menus]);
    const candidates = React.useMemo(() => getCandidateMenus(menus, filters), [menus, filters, feedbackVersion]);
    const draftCount = React.useMemo(() => isFilterOpen
      ? buildCandidateMenus(menus, draftFilters).filter((menu) => !skippedIds.includes(menu.id)).length
      : 0, [isFilterOpen, menus, draftFilters, skippedIds]);
    const visibleMenus = React.useMemo(() => candidates.filter((menu) => !skippedIds.includes(menu.id)), [candidates, skippedIds]);
    const similarMenus = React.useMemo(() => {
      const recent = new Set([...recentIds, ...getRecentMealIds(history, menus)]);
      return getSimilarMenus(visibleMenus, featured, recent, filters);
    }, [visibleMenus, featured, recentIds, history, menus, filters]);
    const activeLabels = getActiveLabels(filters);
    const recentAvoidRecords = React.useMemo(() => getRecentAvoidRecords(history), [history]);
    const historyCalendar = React.useMemo(() => buildHistoryCalendar(history, calendarCursor), [history, calendarCursor]);
    const selectedCalendarRecords = React.useMemo(
      () =>
        history
          .filter((record) => getRecordDateKey(record) === selectedCalendarDate)
          .sort((a, b) => new Date(b.decidedAt || 0) - new Date(a.decidedAt || 0)),
      [history, selectedCalendarDate],
    );
    const menuNameOptions = React.useMemo(() => [...new Set(menus.filter(isLunchRecommendationEnabled).map(lunchChoiceName))]
      .sort((a, b) => a.localeCompare(b, "ko-KR")), [menus]);
    const selectedRecord = selectedCalendarRecords[0];
    const manualMenuName = menuDraft?.text ?? selectedRecord?.name ?? "";
    const staleDraft = menuDraft && menuDraft.version !== selectedRecord?.version;
    const deleteKey = selectedCalendarDate + ":" + (selectedRecord?.version || "");
    const canUndo = undoChange && (!uid || undoChange.version === history.find((item) => item.date === undoChange.date)?.version);
    const profileLocationLabel = getProfileLocationLabel(profile);
    const imports = React.useMemo(() => {
      if (!uid || !isProfileOpen || sync.status !== "ready") return [];
      const dates = new Set(history.map((record) => record.date));
      return [
        { label: "이 브라우저의 이전 회원 기록", source: "local-import", records: api.getLunchHistory() },
        { label: "비회원 기록", source: "guest-import", records: app.api.getLunchHistory() },
      ].map((item) => ({ ...item, records: item.records.filter((record) => !dates.has(record.date)) }))
        .filter((item) => item.records.length);
    }, [api, uid, history, isProfileOpen, sync.status]);
    const isFeaturedSaved = Boolean(featured && history.some((record) => record.date === getDateKey() && recordedChoiceId(record, menus) === featured.id));

    async function importMeals(records, source) {
      const saved = await sync.write((store) => store.importMissing(records, source));
      if (!saved) return;
      setToast(`점심 기록 ${saved.result}개를 가져왔어요.`);
      closeProfileSettings();
    }

    async function replaceMeal(date, record, version) {
      if (uid) return sync.write((store) => store.replaceMeal(date, record, version));
      try {
        api.replaceLunchRecord(date, record);
        setLocalHistory(api.getLunchHistory());
        return {};
      } catch {
        setToast("저장하지 못했어요. 기존 기록은 그대로예요. 브라우저 저장 공간을 확인해주세요.");
        return null;
      }
    }

    async function mutateHistory(date, menu, context, message) {
      const previousRecord = history.find((item) => item.date === date) || null;
      const record = menu ? api.buildLunchRecord(menu, { ...context, date }, previousRecord) : null;
      const saved = await replaceMeal(date, record, previousRecord?.version);
      if (!saved) return null;
      setUndoChange({ date, previousRecord, message, version: saved.result });
      setPendingDeleteDate("");
      setSelectedCalendarDate(date);
      const parsed = parseDateKey(date);
      if (parsed) setCalendarCursor(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
      setMenuDraft(null);
      setFeedbackVersion((version) => version + 1);
      setToast("");
      return { previousRecord };
    }

    async function undoHistoryChange() {
      if (!undoChange) return;
      if (!await replaceMeal(undoChange.date, undoChange.previousRecord, undoChange.version)) return;
      setSelectedCalendarDate(undoChange.date);
      const date = parseDateKey(undoChange.date);
      if (date) setCalendarCursor(new Date(date.getFullYear(), date.getMonth(), 1));
      setMenuDraft(null);
      if (undoChange.date === getDateKey()) closeRestaurantPrompt();
      setUndoChange(null);
      setFeedbackVersion((version) => version + 1);
      setToast("변경 전 기록으로 되돌렸어요.");
    }

    async function deleteHistory(date) {
      if (await mutateHistory(date, null, null, `${formatDateKey(date)} 기록을 삭제했어요.`)) {
        if (date === getDateKey()) closeRestaurantPrompt();
      }
    }

    function saveOptionalFeedback(menuId, feedback) {
      try {
        api.saveFeedback(menuId, feedback);
      } catch {
        // Feedback is optional; a saved meal or current exclusion must still work.
      }
    }

    async function saveProfile(nextProfile, version) {
      if (uid) {
        const saved = await sync.write((store) => store.saveNickname(nextProfile.nickname, version));
        if (saved) {
          closeProfileSettings();
          setToast("닉네임을 저장했어요.");
        }
        return;
      }
      let savedProfile;
      try {
        savedProfile = api.saveProfile(nextProfile);
      } catch {
        setIsProfileOpen(false);
        setToast("닉네임을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.");
        return;
      }
      setLocalProfile(savedProfile);
      setIsProfileOpen(false);
      setProfilePromptContext("");
      setShowProfileNudge(false);
      setToast(`${savedProfile.nickname || "익명"}님, 점심 기록 준비됐습니다.`);
    }

    function openProfileSettings(promptContext = "") {
      account.clearError();
      setShowProfileNudge(false);
      setProfilePromptContext(promptContext);
      setIsProfileOpen(true);
    }

    function closeProfileSettings() {
      setIsProfileOpen(false);
      setProfilePromptContext("");
    }

    function openSearchWindow(url, mapWindow) {
      if (mapWindow && !mapWindow.closed) {
        try {
          mapWindow.opener = null;
        } catch (error) {
          // Some browsers block opener changes. Navigation is still the important part.
        }
        mapWindow.location.href = url;
        return;
      }
      global.open(url, "_blank", "noreferrer");
    }

    function writeNearbyWaitingPage(mapWindow, menu) {
      if (!mapWindow?.document || mapWindow.closed) return;
      const menuName = escapeHtml(menu.name);
      try {
        mapWindow.document.open();
        mapWindow.document.write(`<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${menuName} 근처 식당 찾는 중</title>
    <style>
      :root { color-scheme: light; font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; }
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #fffaf2; color: #171512; }
      main { width: min(420px, calc(100% - 40px)); padding: 28px; border: 1px solid #e9ddce; border-radius: 28px; background: #fffdf8; box-shadow: 0 20px 60px rgba(45, 37, 27, 0.12); }
      span { display: inline-block; margin-bottom: 12px; padding: 7px 12px; border-radius: 999px; background: #e5f3ee; color: #196253; font-weight: 900; }
      h1 { margin: 0 0 12px; font-size: 26px; line-height: 1.2; }
      p { margin: 0; color: #6d665f; line-height: 1.55; font-size: 15px; }
    </style>
  </head>
  <body>
    <main>
      <span>위치 확인 중</span>
      <h1>${menuName} 근처 식당을 찾고 있어요</h1>
      <p>브라우저에서 위치 권한을 허용하면 현재 위치 기준으로 검색 결과가 열립니다. 권한을 거절하면 메뉴명으로만 검색합니다.</p>
    </main>
  </body>
</html>`);
        mapWindow.document.close();
      } catch (error) {
        // Cross-window write can fail in some browser privacy modes. The search fallback still works.
      }
    }

    function setTemporaryNearbyStatus(message, duration = 3200) {
      setNearbyStatus(message);
      window.setTimeout(() => {
        setNearbyStatus((currentMessage) => (currentMessage === message ? "" : currentMessage));
      }, duration);
    }

    function openRestaurantPrompt(menu, context = {}) {
      if (!menu || currentMenuRef.current !== menu.id) return;
      const promptProfile = context.profile || profile;
      const location = context.location || promptProfile?.location || null;
      const locationLabel = context.locationLabel || getProfileLocationLabel(promptProfile) || "";
      setRestaurantPrompt({
        menuId: menu.id,
        menuName: menu.name,
        category: menu.category,
        regionName: context.regionName || locationLabel,
        locationLabel,
        location,
        openedAt: new Date().toISOString(),
      });
      setRestaurantName("");
    }

    function closeRestaurantPrompt() {
      setRestaurantPrompt(null);
      setRestaurantName("");
    }

    function findNearby(menu = featured) {
      if (!menu || isFindingNearby) return;
      analytics.nearby(menu.id);
      const fallbackUrl = getMenuSearchUrl(menu);

      if (!global.navigator?.geolocation) {
        global.open(fallbackUrl, "_blank", "noreferrer");
        setToast("이 브라우저는 위치 확인을 지원하지 않아 메뉴명으로 검색합니다.");
        setTemporaryNearbyStatus("위치 확인을 지원하지 않아 메뉴명으로만 검색을 엽니다.");
        openRestaurantPrompt(menu, {
          regionName: profileLocationLabel,
          locationLabel: profileLocationLabel,
          location: profile?.location || null,
        });
        return;
      }

      const mapWindow = global.open("", "_blank");
      writeNearbyWaitingPage(mapWindow, menu);
      setIsFindingNearby(true);
      setNearbyStatus(`${menu.name} 근처 식당을 찾기 위해 위치 권한을 확인하고 있습니다.`);
      setToast("위치 권한을 확인해주세요. 허용하면 현재 위치 기준으로 찾습니다.");

      global.navigator.geolocation.getCurrentPosition(
        (position) => {
          const location = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: Math.round(position.coords.accuracy || 0),
            capturedAt: new Date().toISOString(),
          };
          const locationLabel = getApproxLocationLabel(location);
          let savedProfile = { ...localProfile, regionName: "", locationLabel, location };
          try {
            savedProfile = api.saveProfile(savedProfile);
            setLocalProfile(savedProfile);
          } catch {
            // Searching is still possible when browser storage is unavailable.
          }
          openSearchWindow(getMenuSearchUrl(menu, { location }), mapWindow);
          openRestaurantPrompt(menu, {
            profile: savedProfile,
            regionName: locationLabel,
            locationLabel,
            location,
          });
          setToast(`${locationLabel} 기준으로 ${menu.name}을 찾습니다.`);
          setTemporaryNearbyStatus(`${locationLabel} 기준으로 ${menu.name} 검색을 열었습니다.`);
          setIsFindingNearby(false);
        },
        (locationError) => {
          const denied = locationError.code === locationError.PERMISSION_DENIED;
          const fallbackMessage = denied ? "위치 권한 없이 메뉴명으로 검색을 엽니다." : "위치를 가져오지 못해 메뉴명으로 검색을 엽니다.";
          openSearchWindow(fallbackUrl, mapWindow);
          openRestaurantPrompt(menu, {
            regionName: profileLocationLabel,
            locationLabel: profileLocationLabel,
            location: profile?.location || null,
          });
          setToast(denied ? "위치 권한 없이 메뉴명으로 검색합니다." : "위치를 가져오지 못해 메뉴명으로 검색합니다.");
          setTemporaryNearbyStatus(fallbackMessage);
          setIsFindingNearby(false);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 1000 * 60 * 5,
        },
      );
    }

    function recommend(nextCandidates = candidates, { nextFilters = filters, resetSkipped = false, rejected, reroll = false } = {}) {
      if (reroll) analytics.reroll(featured?.id);
      const available = getAvailableCandidates(nextCandidates, {
        skippedIds: resetSkipped ? [] : rejected ? [...skippedIds, rejected.id] : skippedIds,
        recentIds,
        historyIds: getRecentMealIds(history, menus),
        currentId: featured?.id,
      });
      const next = pickRecommendation(available, nextFilters);
      if (!next) {
        closeRestaurantPrompt();
        setFeatured(null);
        return;
      }
      if (next.id === featured?.id && next.exampleId === featured.exampleId) {
        setToast("이 조건에 맞는 메뉴가 하나뿐이에요.");
        return;
      }
      pickSpecificMenu(next, reroll);
      setToast(rejected ? `오늘은 ${rejected.name} 제외` : "");
    }

    function applyFilters(nextFilters = draftFilters, resetSkipped = false, source = "dialog") {
      analytics.filters(getActiveLabels(nextFilters), resetSkipped ? "reset" : source);
      setFilters(nextFilters);
      setIsFilterOpen(false);
      recommend(getCandidateMenus(menus, nextFilters), { nextFilters, resetSkipped });
      if (resetSkipped) {
        setSkippedIds([]);
        try { api.saveSkippedMenuIds([]); } catch { setToast("이 화면에서만 제외 목록을 초기화했어요."); }
      }
    }

    function resetFilters() {
      applyFilters(DEFAULT_FILTERS, true);
    }

    function applyPreset(id) {
      const next = { ...filters };
      if (id === "budget") {
        next.budget = filters.budget === "월급 전" ? "상관없음" : "월급 전";
      } else {
        next.moods = filters.moods.includes(id)
          ? filters.moods.filter((mood) => mood !== id)
          : [...filters.moods, id];
      }
      if (!buildCandidateMenus(menus, next).some((item) => !skippedIds.includes(item.id))) {
        setDraftFilters(next);
        setIsFilterOpen(true);
        return;
      }
      applyFilters(next, false, "preset");
    }

    function editTaste() {
      setDraftFilters(filters);
      setIsFilterOpen(true);
    }

    function selectCalendarDate(dateKey) {
      const date = parseDateKey(dateKey);
      if (date) setCalendarCursor(new Date(date.getFullYear(), date.getMonth(), 1));
      setSelectedCalendarDate(dateKey);
      setPendingDeleteDate("");
      setMenuDraft(null);
    }

    function saveManualHistory() {
      if (staleDraft || sync.blocked) return;
      const trimmedName = manualMenuName.trim();
      if (!trimmedName) {
        setToast("기록할 메뉴 이름을 입력해주세요.");
        return;
      }

      const matchedMenu = findRecordedMenu(menus, trimmedName);
      const manualMenu = matchedMenu ? { ...matchedMenu, name: trimmedName } : {
        id: `manual-${trimmedName.replace(/\s+/g, "-")}`,
        name: trimmedName,
        category: "직접 입력",
      };

      mutateHistory(selectedCalendarDate, manualMenu, {
        profile,
        selectedCategories: matchedMenu ? [matchedMenu.category] : [],
        selectedMoods: [],
        moodLabels: ["수동 기록"],
        budgetMode: "직접 추가",
        regionName: profileLocationLabel,
        locationLabel: profileLocationLabel,
        location: profile?.location || null,
        source: "manual",
      }, `${formatDateKey(selectedCalendarDate)} 점심을 저장했어요.`);
    }

    function exportHistoryCsv() {
      if (!history.length) {
        setToast("내보낼 점심 기록이 아직 없습니다.");
        return;
      }

      const rows = [
        ["date", "menu", "restaurant", "category", "budget", "moods", "location", "decidedAt", "source"],
        ...[...history]
          .sort((a, b) => getRecordDateKey(a).localeCompare(getRecordDateKey(b)) || (a.decidedAt || "").localeCompare(b.decidedAt || ""))
          .map((record) => [
            getRecordDateKey(record),
            record.name,
            record.restaurantName || "",
            record.category,
            record.budgetMode,
            (record.moodLabels || []).join(" / "),
            record.locationLabel || record.regionName || "",
            record.decidedAt || "",
            record.source || "decision",
          ]),
      ];
      const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\n");
      const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `babpick-lunch-history-${getDateKey()}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setToast("점심 기록 파일을 내려받았습니다.");
    }

    function pickSpecificMenu(menu, reroll = false) {
      // The draw is final immediately. Only the old photo stays for the transition.
      const previous = reroll && resultRef.current?.querySelector(".verdict-photo img");
      const animate = previous?.naturalWidth && !global.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setOutgoingPhoto(animate ? previous.currentSrc : null);
      setFeatured(menu);
      setRecentIds((ids) => [menu.id, ...ids.filter((id) => id !== menu.id)].slice(0, 18));
      closeRestaurantPrompt();
      setSelectedMenu(null);
      setToast("");
      if (!reroll && resultRef.current?.getBoundingClientRect().top < 0) {
        resultRef.current.scrollIntoView({ block: "start" });
      }
    }

    async function decideMenu(menu = featured) {
      if (!menu) return;
      const saved = await mutateHistory(getDateKey(), menu, {
        profile,
        selectedCategories: filters.categories,
        selectedMoods: filters.moods,
        moodLabels: filters.moods.map(getMoodLabel),
        budgetMode: filters.budget,
        regionName: profileLocationLabel,
        locationLabel: profileLocationLabel,
        location: profile?.location || null,
      }, `${menu.name}, 오늘 점심으로 기록했어요.`);
      if (!saved) return;
      if (consent === "yes") {
        analytics.decide(menu.id, saved.previousRecord && recordedChoiceId(saved.previousRecord, menus));
      }
      saveOptionalFeedback(menu.id, { verdict: "accepted" });
      if (selectedMenu?.id === menu.id) setSelectedMenu(null);
      if (featured?.id !== menu.id) pickSpecificMenu(menu);
      if (!profile && !uid) {
        setShowProfileNudge(true);
      }
    }

    async function saveRestaurantChoice() {
      const trimmedRestaurantName = restaurantName.trim();
      if (!trimmedRestaurantName) {
        setToast("식당 이름을 적어주면 내 점심로그에 함께 저장할 수 있어요.");
        return;
      }
      if (!restaurantPrompt) return;

      // Adding a restaurant must not replace the recorded dish with a sample topping.
      const today = history.find((record) => record.date === getDateKey());
      const sameLunch = today && recordedChoiceId(today, menus) === restaurantPrompt.menuId;
      const promptMenu = sameLunch
        ? { id: today.menuId, name: today.name, category: today.category }
        : { id: restaurantPrompt.menuId, name: restaurantPrompt.menuName, category: restaurantPrompt.category };

      const saved = await mutateHistory(getDateKey(), promptMenu, {
        source: "restaurant",
        profile,
        restaurantName: trimmedRestaurantName,
        selectedCategories: filters.categories,
        selectedMoods: filters.moods,
        moodLabels: filters.moods.map(getMoodLabel),
        budgetMode: filters.budget,
        regionName: restaurantPrompt.regionName || restaurantPrompt.locationLabel || profileLocationLabel,
        locationLabel: restaurantPrompt.locationLabel || profileLocationLabel,
        location: restaurantPrompt.location || profile?.location || null,
      }, `${trimmedRestaurantName}, 내 점심로그에 저장했어요.`);
      if (!saved) return;
      closeRestaurantPrompt();
    }

    function rejectMenu(menu = featured) {
      if (!menu) return;
      analytics.reject(menu.id);
      saveOptionalFeedback(menu.id, { verdict: "rejected" });
      const nextSkippedIds = [menu.id, ...skippedIds.filter((id) => id !== menu.id)];
      setSkippedIds(nextSkippedIds);
      try { api.saveSkippedMenuIds(nextSkippedIds); } catch { /* Keep this session's exclusions even if storage is unavailable. */ }
      if (selectedMenu?.id === menu.id) setSelectedMenu(null);
      setFeedbackVersion((version) => version + 1);

      if (featured?.id === menu.id) recommend(candidates, { rejected: menu });
      else setToast(`오늘은 ${menu.name} 제외`);
    }

    function handleFeedback(verdict) {
      if (!selectedMenu) return;
      if (verdict === "accepted") {
        decideMenu(selectedMenu);
        return;
      }
      rejectMenu(selectedMenu);
    }

    React.useEffect(() => analytics.subscribe(setConsent), []);

    React.useEffect(() => {
      if (consent === "yes" && featured) analytics.shown(featured.id);
    }, [featured, consent]);

    const waitingForAccount = sync.status === "loading";
    React.useEffect(() => {
      if (waitingForAccount) return;
      let isMounted = true;

      async function boot() {
        try {
          const menuData = await app.api.getMenus();
          if (!isMounted) return;
          const initialCandidates = getCandidateMenus(menuData, filters);
          analytics.setCatalog(hasActiveFilters(filters) ? buildCandidateMenus(menuData, DEFAULT_FILTERS) : initialCandidates);
          const initialPool = getAvailableCandidates(initialCandidates, {
            historyIds: getRecentMealIds(history, menuData), skippedIds,
          });
          setMenus(menuData);
          const initial = initialPool.find((menu) => menu.id === previousPick?.id) || pickRecommendation(initialPool, filters);
          setFeatured(initial);
          if (initial) setRecentIds([initial.id]);
        } catch (loadError) {
          setError(loadError.message);
        } finally {
          if (isMounted) setIsLoading(false);
        }
      }

      boot();
      return () => {
        isMounted = false;
      };
    }, [waitingForAccount]);

    React.useEffect(() => {
      if (view !== "pick") setOutgoingPhoto(null);
    }, [view]);

    React.useEffect(() => {
      if (!toast) return undefined;
      const timer = window.setTimeout(() => setToast(""), 2400);
      return () => window.clearTimeout(timer);
    }, [toast]);

    if (isLoading) {
      return (
        <main className="app-shell">
          <section className="empty-state">
            <h1>밥픽 · 오늘 점심 뭐 먹지?</h1>
            <p className="muted" role="status">오늘의 메뉴를 준비하고 있어요.</p>
          </section>
        </main>
      );
    }

    if (error) {
      return (
        <main className="app-shell">
          <section className="empty-state">
            <h1>메뉴 데이터를 불러오지 못했습니다</h1>
            <p className="muted">{error}</p>
          </section>
        </main>
      );
    }

    return (
      <main className="app-shell">
        <header className="top-bar">
          <h1 className="brand">
            <Soup size={32} strokeWidth={2.4} aria-hidden="true" />밥픽
            <span className="visually-hidden"> · 직장인 점심 메뉴 추천</span>
          </h1>
          <nav className="view-switch" aria-label="화면 선택">
            <button aria-pressed={view === "pick"} onClick={() => setView("pick")}>오늘의 메뉴</button>
            <button aria-pressed={view === "history"} onClick={() => setView("history")}>점심 기록</button>
          </nav>
          <time dateTime={getDateKey()}>{new Date().toLocaleDateString("ko-KR", {month:"long", day:"numeric", weekday:"long"})}</time>
          <button className="profile-button" type="button" aria-label={uid ? "내 기록 설정" : "로그인 및 내 기록 설정"} title={uid ? "내 기록 설정" : "로그인 및 내 기록 설정"} onClick={() => openProfileSettings()}>
            <CircleUserRound size={24} aria-hidden="true" /><span>{profile?.nickname || account.user?.name || (uid ? "내 계정" : "로그인")}</span>
          </button>
        </header>

        {!isProfileOpen && !selectedMenu && <SyncNotice sync={sync} />}
        {canUndo && (
          <aside className="undo-notice" aria-label="기록 변경 되돌리기">
            <span role="status">{undoChange.message}</span>
            <button className="text-btn" disabled={sync.blocked} onClick={undoHistoryChange}><Undo2 size={16} aria-hidden="true" />되돌리기</button>
            <button className="icon-button" aria-label="되돌리기 안내 닫기" title="닫기" onClick={() => setUndoChange(null)}><X size={18} aria-hidden="true" /></button>
          </aside>
        )}
        <div className="decision-layout">
          {view === "pick" ? (
            <>
              <section className="state-guide" aria-label="추천 조건">
                <button className="btn taste-button" type="button" onClick={editTaste}>
                  <SlidersHorizontal size={17} aria-hidden="true" />입맛 맞추기
                </button>
                <PresetStrip presets={PRESET_OPTIONS} onSelect={applyPreset} filters={filters} />
                {(activeLabels.length > 0 || skippedIds.length > 0) && (
                  <div className="filter-summary">
                    <span>{activeLabels.join(" · ")}{activeLabels.length ? "  /  " : ""}{visibleMenus.length}개 메뉴</span>
                    <button className="text-btn" onClick={resetFilters} title="조건과 오늘 제외한 메뉴 초기화"><RotateCcw size={15} />아무거나</button>
                  </div>
                )}
              </section>
              {featured ? (
                <section ref={resultRef} className={`verdict${outgoingPhoto ? " is-rolling" : ""}`} aria-label="오늘의 추천 메뉴">
                  <div className="photo-reel">
                    <MenuPhoto menu={featured} className="verdict-photo" eager onOpen={() => setSelectedMenu(featured)} />
                    {outgoingPhoto && (
                      <img key={outgoingPhoto} className="outgoing-photo" src={outgoingPhoto} alt="" aria-hidden="true"
                        onAnimationEnd={() => setOutgoingPhoto(null)} />
                    )}
                  </div>
                  <div className="verdict-copy">
                    <div className="verdict-label"><strong>{isFeaturedSaved ? "오늘의 점심" : "오늘의 픽"}</strong><span>{featured.category}</span></div>
                    <div aria-live="polite" aria-atomic="true" className="dish-text">
                      <h2 key={featured.id} className={getMenuNameSizeClass(featured.name)}>{featured.name}</h2>
                      <p>{getMenuCatchphrase(featured)}</p>
                    </div>
                    <div className="traits">
                      {getDisplayKeywords(featured).map((word) => <span key={word}>{word}</span>)}
                    </div>
                    <div className="action-row">
                      {isFeaturedSaved ? (
                        <button className="btn btn-primary" onClick={() => findNearby()} disabled={isFindingNearby}>
                          <MapPin size={19} />{isFindingNearby ? "위치 확인 중" : "근처 식당 찾기"}
                        </button>
                      ) : (
                        <button className="btn btn-primary" disabled={sync.blocked} onClick={() => decideMenu()}>
                          <Check size={20} />이걸로 결정!
                        </button>
                      )}
                      <button className="btn reroll-button" disabled={sync.saving} onClick={() => recommend(candidates, { reroll: true })} aria-label="다른 메뉴 돌리기">
                        <RefreshCw key={featured.id} size={18} aria-hidden="true" />다른 메뉴
                      </button>
                    </div>
                    <div className="secondary-actions">
                      {isFeaturedSaved ? (
                        <button className="text-btn" onClick={() => setView("history")}><Check size={16} />기록 보기</button>
                      ) : (
                        <button className="text-btn" onClick={() => findNearby()} disabled={isFindingNearby}>
                          <MapPin size={16} />{isFindingNearby ? "위치 확인 중" : "근처에서 찾기"}
                        </button>
                      )}
                      <button className="text-btn" onClick={() => setSelectedMenu(featured)}><Info size={16} />메뉴 정보</button>
                      {!isFeaturedSaved && <button className="text-btn" onClick={() => rejectMenu()}><Ban size={15} />오늘은 아님</button>}
                    </div>
                    {isFeaturedSaved && showProfileNudge && !profile && !restaurantPrompt && (
                      <aside className="profile-nudge" aria-label="점심로그 이름 설정 안내">
                        <div>
                          <strong>점심 기록에 이름을 붙일까요?</strong>
                        </div>
                        <div className="profile-nudge-actions">
                          <button className="btn btn-primary" type="button" onClick={() => openProfileSettings("afterDecision")}>
                            이름 정하기
                          </button>
                          <button className="btn" type="button" onClick={() => setShowProfileNudge(false)}>
                            나중에
                          </button>
                        </div>
                      </aside>
                    )}
                    {nearbyStatus && (
                      <p className="nearby-status" role="status">
                        {nearbyStatus}
                      </p>
                    )}
                    {restaurantPrompt && (
                      <section className="restaurant-prompt" aria-label="식당 기록">
                        <div className="restaurant-prompt-copy">
                          <span>내 식당 기록</span>
                          <h3>어디로 정했나요?</h3>
                          <p>
                            {restaurantPrompt.menuName} 먹을 식당을 내 점심로그에 남겨두세요.
                          </p>
                        </div>
                        <div className="restaurant-record-row">
                          <input
                            type="text"
                            value={restaurantName}
                            maxLength={120}
                            placeholder="예: 회사 앞 김치찜집"
                            aria-label="오늘 먹을 식당 이름"
                            onChange={(event) => setRestaurantName(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" && !event.nativeEvent.isComposing) saveRestaurantChoice();
                            }}
                          />
                          <button className="btn btn-accent btn-next-action" type="button" disabled={sync.blocked} onClick={saveRestaurantChoice}>
                            기록
                          </button>
                          <button className="btn" type="button" onClick={() => closeRestaurantPrompt()}>
                            건너뛰기
                          </button>
                        </div>
                      </section>
                    )}
                  </div>
                </section>
              ) : (
                <section className="empty-state" aria-label="추천 후보 없음">
                  <h2>지금 조건에는 남은 메뉴가 없어요</h2>
                  <p>입맛을 조금 바꾸거나, 오늘 제외한 메뉴까지 다시 골라보세요.</p>
                  <div className="button-row">
                    <button className="btn btn-primary" onClick={() => { setDraftFilters(filters); setIsFilterOpen(true); }}>입맛 바꾸기</button>
                    <button className="btn" onClick={resetFilters}>조건과 제외 목록 초기화</button>
                  </div>
                </section>
              )}

              <ResultList
                menus={similarMenus}
                onOpen={setSelectedMenu}
                onPick={pickSpecificMenu}
                getReason={getMenuCatchphrase}
              />
            </>
          ) : (
            <aside className="popular-band history-band" aria-label="내 점심 기록">
              <div className="band-title-row">
                <div>
                  <h2>내 점심로그</h2>
                  <p className="muted small">최근 2일은 추천에서 살짝 피해요.</p>
                </div>
                <button className="icon-button download-action" type="button" onClick={exportHistoryCsv} aria-label="점심 기록 파일 내려받기" title="점심 기록 내려받기">
                  <Download size={19} aria-hidden="true" />
                </button>
              </div>

              <section className="recent-avoid">
                <h3>최근 먹은 것</h3>
                {recentAvoidRecords.length ? (
                  <ol className="popular-list history-list">
                    {recentAvoidRecords.map((record) => (
                      <li className="popular-item" key={record.id}>
                        <span className="rank history-date">{getHistoryOffsetLabel(record)}</span>
                        <button className="popular-name" type="button" onClick={() => selectCalendarDate(getRecordDateKey(record))}>
                          {record.name}
                        </button>
                        <span className="popular-vibe">{record.category || formatHistoryTime(record)}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="muted small">어제와 그제 기록이 아직 없어요.</p>
                )}
              </section>

              <section className="history-calendar" aria-label={`${historyCalendar.title} 점심 캘린더`}>
                <div className="calendar-head">
                  <button className="calendar-nav" type="button" onClick={() => setCalendarCursor((date) => shiftMonth(date, -1))} aria-label="이전 달">
                    <ChevronLeft size={19} aria-hidden="true" />
                  </button>
                  <h3>{historyCalendar.title}</h3>
                  <button className="calendar-nav" type="button" onClick={() => setCalendarCursor((date) => shiftMonth(date, 1))} aria-label="다음 달">
                    <ChevronRight size={19} aria-hidden="true" />
                  </button>
                </div>
                <div className="calendar-weekdays" aria-hidden="true">
                  {["일", "월", "화", "수", "목", "금", "토"].map((day) => (
                    <span key={day}>{day}</span>
                  ))}
                </div>
                <div className="calendar-grid">
                  {historyCalendar.cells.map((cell, index) => {
                    if (!cell) return <span className="calendar-cell is-empty" key={`empty-${index}`} />;
                    const firstRecord = cell.records[0];
                    return (
                      <button
                        className={`calendar-cell ${cell.records.length ? "has-record" : ""} ${cell.isToday ? "is-today" : ""} ${cell.dateKey === selectedCalendarDate ? "is-selected" : ""}`}
                        type="button"
                        key={cell.dateKey}
                        onClick={() => selectCalendarDate(cell.dateKey)}
                        aria-label={firstRecord ? `${cell.day}일 ${firstRecord.name}` : `${cell.day}일 기록 없음`}
                      >
                        <span className="calendar-day">{cell.day}</span>
                        {firstRecord && <span className="calendar-menu">{firstRecord.name}</span>}
                        {cell.records.length > 1 && <span className="calendar-more">+{cell.records.length - 1}</span>}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="calendar-detail" aria-label="선택한 날짜 점심 기록">
                <div className="calendar-detail-head">
                  <strong>{formatDateKey(selectedCalendarDate)}</strong>
                  <span className="muted small">{selectedCalendarRecords.length ? "기록 있음" : "비어 있음"}</span>
                </div>
                {selectedCalendarRecords.length ? (
                  <div className="calendar-record-list">
                    {selectedCalendarRecords.map((record) => (
                      <div className="calendar-record" key={record.id}>
                        <span>{record.name}</span>
                        <small>{record.restaurantName ? `${record.restaurantName} · ${record.category || formatHistoryTime(record)}` : record.category || formatHistoryTime(record)}</small>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="muted small">먹었던 음식을 적어두면 점심 캘린더를 쉽게 관리할 수 있어요.</p>
                )}
                <div className="manual-record-row">
                  <input
                    type="text"
                    list="menu-name-options"
                    value={manualMenuName}
                    maxLength={120}
                    aria-label={selectedCalendarRecords.length ? "다른 메뉴를 드셨다면 메뉴 이름을 고쳐주세요" : "먹었던 메뉴 이름을 적어주세요"}
                    placeholder={selectedCalendarRecords.length ? "다른 걸 드셨으면 고쳐주세요" : "먹었던 메뉴 이름을 적어주세요"}
                    onChange={(event) => setMenuDraft({ text: event.target.value, version: selectedRecord?.version })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.nativeEvent.isComposing) saveManualHistory();
                    }}
                  />
                  <button className="btn btn-primary" type="button" disabled={sync.blocked || Boolean(staleDraft)} onClick={saveManualHistory}>
                    {selectedCalendarRecords.length ? "수정" : "추가"}
                  </button>
                </div>
                {staleDraft && (
                  <p className="small" role="status">다른 기기에서 이 날짜의 기록을 바꿨어요. <button type="button" className="text-btn" onClick={() => setMenuDraft(null)}>최신 기록 불러오기</button></p>
                )}
                <datalist id="menu-name-options">
                  {menuNameOptions.map((menuName) => (
                    <option value={menuName} key={menuName} />
                  ))}
                </datalist>
                {selectedCalendarRecords.length > 0 && (
                  <div className="record-delete-actions">
                    {pendingDeleteDate === deleteKey ? (
                      <React.Fragment>
                        <span>이 날짜의 기록을 삭제할까요?</span>
                        <button className="text-btn" disabled={sync.blocked} onClick={() => deleteHistory(selectedCalendarDate)}>삭제하기</button>
                        <button className="text-btn" onClick={() => setPendingDeleteDate("")}>취소</button>
                      </React.Fragment>
                    ) : <button className="text-btn" disabled={sync.blocked} onClick={() => setPendingDeleteDate(deleteKey)}><Trash2 size={15} aria-hidden="true" />기록 삭제</button>}
                  </div>
                )}
              </section>
              <p className="storage-note">{uid
                ? sync.status === "ready" ? "내 Google 계정으로 동기화돼요." : "연결된 계정의 최신 기록을 확인할 수 없어요."
                : "이 브라우저에 저장돼요. 로그인하면 다른 기기에서도 기록을 볼 수 있어요."}</p>
            </aside>
          )}
        </div>

        {analytics.enabled && (
          <AnalyticsChoice consent={consent} onChoose={(allowed) => setConsent(analytics.choose(allowed))} />
        )}

        {isFilterOpen && (
          <FilterModal
            categories={categories}
            moodOptions={MOOD_OPTIONS}
            filters={draftFilters}
            onChange={setDraftFilters}
            onClose={() => setIsFilterOpen(false)}
            count={draftCount}
            onApply={() => applyFilters()}
            onReset={resetFilters}
          />
        )}

        {isProfileOpen && (
          <ProfileModal
            profile={profile}
            account={account}
            sync={sync}
            onToggleAccount={() => account.toggle({ id: featured?.id, filters, view })}
            imports={imports}
            onImport={importMeals}
            promptContext={profilePromptContext}
            onSave={saveProfile}
            onClose={closeProfileSettings}
          />
        )}

        {selectedMenu && (
          <DetailModal
            menu={selectedMenu}
            reason={buildReason(selectedMenu, filters)}
            hasActiveFilters={hasActiveFilters(filters)}
            onClose={() => setSelectedMenu(null)}
            onFeedback={handleFeedback}
            saveBlocked={sync.blocked}
            syncNotice={<SyncNotice sync={sync} />}
            onNearbySearch={() => { pickSpecificMenu(selectedMenu); findNearby(selectedMenu); }}
            isFindingNearby={isFindingNearby}
            nearbyStatus={nearbyStatus}
          />
        )}

        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </main>
    );
  }

  function authMessage(error) {
    switch (error?.code) {
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "로그인을 취소했어요. 비회원으로 계속 이용할 수 있어요.";
      case "auth/popup-blocked":
        return "로그인 창이 차단됐어요. 브라우저에서 밥픽 팝업을 허용해 주세요.";
      case "auth/unauthorized-domain":
      case "auth/operation-not-allowed":
      case "auth/configuration-not-found":
        return "이 주소에서는 아직 Google 로그인을 사용할 수 없어요. 비회원으로 이용해 주세요.";
      case "auth/network-request-failed":
        return "인터넷 연결을 확인한 뒤 다시 시도해 주세요.";
      default:
        return "Google 로그인을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.";
    }
  }

  function Session() {
    const [user, setUser] = React.useState(undefined);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState("");
    const client = React.useRef(null);
    const pendingPick = React.useRef(null);

    React.useEffect(() => {
      let active = true;
      let unsubscribe;
      import("./firebaseAuth.mjs").then((auth) => {
        if (!active) return;
        client.current = auth;
        unsubscribe = auth.watchAccount((next) => {
          if (!active) return;
          setError("");
          // Only an explicit guest sign-in carries a pick, never account restoration or logout.
          setUser(next ? { ...next, previousPick: pendingPick.current } : null);
          pendingPick.current = null;
        });
      }).catch(() => {
        if (!active) return;
        client.current = null;
        setError("로그인 기능을 불러오지 못했어요. 비회원으로 계속 이용할 수 있어요.");
        setUser(null);
      });
      return () => {
        active = false;
        unsubscribe?.();
      };
    }, []);

    async function toggle(pick) {
      if (!client.current || busy) return;
      pendingPick.current = user ? null : pick;
      setBusy(true);
      setError("");
      try {
        if (user) await client.current.logout();
        else await client.current.login();
      } catch (reason) {
        pendingPick.current = null;
        setError(user ? "로그아웃하지 못했어요. 다시 시도해 주세요." : authMessage(reason));
      } finally {
        setBusy(false);
      }
    }

    if (user === undefined) return <main className="app-shell empty-state" role="status">오늘의 메뉴를 준비하고 있어요.</main>;
    // Reset transient state (undo, calendar selection, open dialogs) on account switches.
    return <App key={user ? `account:${user.uid}` : "guest"} account={{
      user, busy, error, toggle, unavailable: !client.current,
      clearError: () => { if (client.current) setError(""); },
    }} />;
  }

  const root = ReactDOM.createRoot(document.getElementById("root"));
  root.render(<Session />);
})(window);
