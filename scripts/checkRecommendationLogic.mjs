import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  STRONG_MOOD_KEYS,
  getCandidateMenus,
  getLunchWeight,
  hasFastSignals,
  isColdMenu,
  isLunchRecommendationEnabled,
  lunchChoiceId,
  matchesBudgetFilter,
  pickRecommendation,
} from "../src/recommendationEngine.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");
const menus = JSON.parse(fs.readFileSync(path.join(projectRoot, "src/data/menus.json"), "utf8"));
const rules = JSON.parse(fs.readFileSync(path.join(projectRoot, "src/data/recommendationRules.json"), "utf8"));
const DEFAULT_FILTERS = { categories: [], moods: [], budget: "상관없음" };

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function filters(overrides = {}) {
  return { ...DEFAULT_FILTERS, ...overrides };
}

const defaultCandidates = getCandidateMenus(menus, DEFAULT_FILTERS);
const eligibleMenus = menus.filter(isLunchRecommendationEnabled);
const choices = new Set(eligibleMenus.map((menu) => lunchChoiceId(menu.id)));
assert(defaultCandidates.length === choices.size, "기본 추천에서 대표 메뉴가 누락되거나 중복됐습니다.");
const excludedIds = new Set(menus.filter((menu) => !isLunchRecommendationEnabled(menu)).map((menu) => menu.id));
for (const [id, policy] of Object.entries(rules.lunchOverrides)) {
  assert(excludedIds.has(id) === !policy.enabled, `${id}: 추천 제외 규칙이 반영되지 않았습니다.`);
}

const reachableIds = new Set();
const totalWeight = defaultCandidates.reduce((sum, menu) => sum + getLunchWeight(menu, DEFAULT_FILTERS), 0);
let cumulativeWeight = 0;
defaultCandidates.forEach((menu) => {
  const weight = getLunchWeight(menu, DEFAULT_FILTERS);
  const random = () => (cumulativeWeight + weight / 2) / totalWeight;
  reachableIds.add(pickRecommendation(defaultCandidates, DEFAULT_FILTERS, { random }).id);
  cumulativeWeight += weight;
});
assert([...choices].every((id) => reachableIds.has(id)), `아무거나에서 도달 가능한 메뉴가 ${reachableIds.size}개뿐입니다.`);
assert(![...reachableIds].some((id) => excludedIds.has(id)), "제외 메뉴가 추첨에 포함됐습니다.");
assert(pickRecommendation(menus.filter((menu) => excludedIds.has(menu.id)), DEFAULT_FILTERS) === null, "제외 메뉴만 있는 풀에서 추첨이 됐습니다.");

const weightedFixture = [
  { id: "regular", decisionScore: 10, imageUrl: "https://example.com/food.jpg" },
  { id: "occasional", decisionScore: 10, imageUrl: "./assets/food.jpg", lunchRecommendation: { enabled: true, weight: 0.25 } },
  { id: "excluded", decisionScore: 99999, lunchRecommendation: { enabled: false, weight: 0 } },
];
for (const activeFilters of [DEFAULT_FILTERS, filters({ moods: ["solo"] })]) {
  const counts = { regular: 0, occasional: 0 };
  for (let index = 0; index < 1000; index += 1) {
    const picked = pickRecommendation(weightedFixture, activeFilters, { random: () => (index + 0.5) / 1000 });
    assert(picked.id in counts, "제외 메뉴가 직접 추첨에서 되살아났습니다.");
    counts[picked.id] += 1;
  }
  assert(counts.regular === 800 && counts.occasional === 200, `빈도 가중치가 4:1로 적용되지 않았습니다: ${JSON.stringify(counts)}`);
}

const scoreSkewedCandidates = [
  { id: "low-score", decisionScore: -9999 },
  { id: "high-score", decisionScore: 9999 },
];
assert(pickRecommendation(scoreSkewedCandidates, DEFAULT_FILTERS, { random: () => 0.1 }).id === "low-score", "아무거나가 점수가 높은 메뉴를 우대합니다.");
assert(pickRecommendation(scoreSkewedCandidates, DEFAULT_FILTERS, { random: () => 0.9 }).id === "high-score", "아무거나가 후보 순서를 균등하게 사용하지 않습니다.");

const spicyFilters = filters({ moods: ["spicy"] });
const spicyCandidates = getCandidateMenus(menus, spicyFilters);
for (const name of ["순대", "타코", "비빔밥", "미고랭", "김치말이국수", "치킨티카마살라", "인도커리세트"]) {
  assert(!spicyCandidates.some((menu) => menu.name === name), `${name}: 기본 조리 기준 매운맛이 아닌 메뉴가 포함됐습니다.`);
}
// Sweep fixed probability intervals rather than use a flaky random sample.
for (const mood of ["spicy", "soup", "solo", "noTime", "hangover", "diet", "team", "comfort", "meeting", "safe", "rainy"]) {
  const active = filters({ moods: [mood] });
  const pool = getCandidateMenus(menus, active);
  const counts = new Map();
  const samples = 10000;
  for (let index = 0; index < samples; index += 1) {
    const picked = pickRecommendation(pool, active, { random: () => (index + 0.5) / samples });
    counts.set(picked.id, (counts.get(picked.id) || 0) + 1);
  }
  assert(counts.size > 8, `${mood}: 상위 메뉴에만 추천이 집중됩니다.`);
  assert(Math.max(...counts.values()) / samples < 0.1, `${mood}: 한 메뉴가 첫 추천의 10% 이상을 차지합니다.`);
  if (mood === "spicy" || mood === "soup" || mood === "noTime") {
    assert(counts.size === pool.length, `${mood}: 조건을 통과했지만 뽑히지 않는 메뉴가 있습니다.`);
  }
}

const chineseFilters = filters({ categories: ["중식"], moods: ["hangover", "spicy", "soup"] });
const chineseCandidates = getCandidateMenus(menus, chineseFilters);
const chineseNames = chineseCandidates.map((menu) => menu.name);
assert(chineseCandidates.length > 0, "중식+해장+매운+국물 후보가 없습니다.");
assert(!chineseNames.some((name) => ["유산슬덮밥", "잡채밥", "볶음밥", "고추잡채밥"].includes(name)), `중식 강한 조건에 맞지 않는 메뉴가 섞였습니다: ${chineseNames.join(", ")}`);
assert(chineseCandidates.every((menu) => menu.spiceLevel >= 2 && menu.soupLevel >= 1 && menu.hangoverFit >= 3), "중식 강한 조건 후보의 수치가 맞지 않습니다.");

const companyCardCandidates = getCandidateMenus(menus, filters({ budget: "법카" }));
const companyCardNames = new Set(companyCardCandidates.map((menu) => menu.name));
const companyChoices = new Set(menus.filter((menu) => rules.companyCardMenus.includes(menu.name)).map((menu) => lunchChoiceId(menu.id)));
assert(companyCardCandidates.length === companyChoices.size, `법카 후보 수가 규칙 파일과 다릅니다: ${companyCardCandidates.length}`);
assert(companyCardCandidates.every((menu) => companyChoices.has(menu.id) && matchesBudgetFilter(menu, "법카")), "법카 메뉴가 아닌 후보가 섞였습니다.");
for (const name of ["한우구이정식", "대게정식", "스페셜초밥", "장어덮밥"]) {
  const menu = menus.find((item) => item.name === name);
  assert(getLunchWeight(menu, DEFAULT_FILTERS) < 1, `${name}: 기본 빈도가 낮아지지 않았습니다.`);
  for (const budget of ["월급날", "법카"]) {
    assert(getLunchWeight(menu, filters({ budget })) === 1, `${name}: ${budget} 선택 시 빈도가 복원되지 않습니다.`);
  }
}
assert(companyCardNames.has("한우구이정식") && companyCardNames.has("고추잡채밥"), "사용자가 지정한 법카 메뉴가 빠졌습니다.");
assert(menus.every((menu) => menu.budget_tag !== "법카"), "가격대 필드에 법카 값이 남아 있습니다.");
assert(menus.every((menu) => matchesBudgetFilter(menu, "법카") === menu.walletTags.includes("법카")), "법카 필터와 walletTags가 일치하지 않습니다.");

for (const menu of menus) {
  const recommended = new Set(menu.recommendedMoods || []);
  const blocked = new Set(menu.blockedMoods || []);
  const avoid = new Set(menu.avoidMoods || []);
  assert(![...recommended].some((mood) => blocked.has(mood) || avoid.has(mood)), `${menu.name}: 추천 무드가 차단/피하기와 겹칩니다.`);
  assert(![...blocked].some((mood) => avoid.has(mood)), `${menu.name}: 차단 무드가 피하기와 겹칩니다.`);
  assert(menu.quick === hasFastSignals(menu), `${menu.name}: quick 값과 실제 속도 신호가 다릅니다.`);
}

const situationLabels = {
  spicy: "매운 걸로", soup: "국물 필요", hangover: "해장 필요", noTime: "시간 없음", diet: "다이어트",
  safe: "실패 금지", team: "팀점심", solo: "혼밥", comfort: "속 편하게", meeting: "미팅 전",
  sleepy: "입맛 깨우기", rainy: "비 오는 날",
};
for (const [mood, label] of Object.entries(situationLabels)) {
  const candidates = getCandidateMenus(menus, filters({ moods: [mood] }));
  const ids = new Set(candidates.map((item) => item.exampleId || item.id));
  const choiceIds = new Set(candidates.map((item) => item.id));
  assert(choiceIds.size === candidates.length, `${label}: 같은 메뉴가 중복 추첨됩니다.`);
  for (const menu of eligibleMenus) {
    const included = choiceIds.has(lunchChoiceId(menu.id));
    if (menu.situation_tags.includes(label)) {
      assert(included && !menu.avoidMoods.includes(mood) && !menu.blockedMoods.includes(mood), `${menu.name}: ${label} 태그와 추천 조건이 충돌합니다.`);
    }
    if (menu.blockedMoods.includes(mood) || (STRONG_MOOD_KEYS.includes(mood) && menu.avoidMoods.includes(mood))) {
      assert(!ids.has(menu.id), `${menu.name}: ${label} 조건에서 제외되지 않았습니다.`);
    }
    if (mood === "noTime" && menu.keywords.includes("빠름")) assert(included && hasFastSignals(menu), `${menu.name}: 빠름 표시를 확인하세요.`);
    if (mood === "soup" && menu.keywords.some((word) => word.includes("국물"))) assert(included && menu.soupLevel > 0, `${menu.name}: 국물 표시를 확인하세요.`);
  }
}

const hangoverNames = new Set(getCandidateMenus(menus, filters({ moods: ["hangover"] })).map((menu) => menu.name));
for (const name of ["단호박수프", "렌틸수프", "국물떡볶이", "김치나베돈카츠", "닭볶음탕"]) {
  assert(!hangoverNames.has(name), `${name}: 국물만으로 해장 메뉴가 되면 안 됩니다.`);
}

for (const category of [...new Set(menus.map((menu) => menu.category))]) {
  for (const budget of ["상관없음", "월급 전", "월급날", "법카"]) {
    const candidates = getCandidateMenus(menus, filters({ categories: [category], budget }));
    assert(candidates.every(isLunchRecommendationEnabled), `${category}/${budget}: 제외 메뉴가 후보로 복귀했습니다.`);
  }
}

const dietNames = new Set(getCandidateMenus(menus, filters({ moods: ["diet"] })).map((menu) => menu.name));
for (const name of ["된장찌개", "순두부찌개", "마파두부밥", "유산슬덮밥", "갈치조림"]) {
  assert(!dietNames.has(name), `${name}: 다이어트 후보에 들어왔습니다.`);
}
assert(isColdMenu(menus.find((menu) => menu.name === "냉면")), "냉면이 차가운 메뉴로 분류되지 않았습니다.");
assert(isColdMenu(menus.find((menu) => menu.name === "중화냉면")), "중화냉면이 차가운 메뉴로 분류되지 않았습니다.");
assert(isColdMenu(menus.find((menu) => menu.name === "묵밥")), "묵밥이 차가운 메뉴로 분류되지 않았습니다.");

console.log(`추천 알고리즘 검사 완료: 아무거나 ${reachableIds.size}개 전체 도달, ${excludedIds.size}개 제외, 빈도 가중치 4:1, 법카 ${companyCardCandidates.length}개, 중식 강한 조건 ${chineseCandidates.length}개`);
