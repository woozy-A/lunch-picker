import lunchGroups from "./data/lunchGroups.json" with { type: "json" };

export const STRONG_MOOD_KEYS = ["spicy", "soup", "hangover", "noTime", "diet"];

const FAST_TAGS = ["fast", "quick", "portable", "sandwich", "burger", "wrap", "kimbap"];
const COLD_TAGS = ["cold", "cold-soup"];
const PRICE_BUDGET_TAGS = ["가볍게", "평범하게", "오늘은 써도 됨"];
// An optional collection, not a popularity score or a limit on the default draw.
const CLASSICS = new Set([
  "백반정식", "김치찌개", "편의점도시락", "제육볶음", "순두부찌개", "햄치즈샌드위치",
  "순대국밥", "돈카츠정식", "된장찌개", "비빔밥", "김밥", "짜장면", "부대찌개", "칼국수",
]);

// The first ID is the stable lunch choice. Other IDs remain valid for past meals.
const groupsById = new Map(lunchGroups.flatMap((group) => group.ids.map((id) => [id, group])));
export function lunchChoiceId(id) {
  return groupsById.get(id)?.ids[0] ?? id;
}

export function lunchChoiceName(menu) {
  return groupsById.get(menu.id)?.name || menu.name;
}

const compactName = (name) => name.replace(/\s+/g, "");
export function findRecordedMenu(menus, name) {
  const key = compactName(name);
  if (!key) return null;
  const exact = menus.find((menu) => compactName(menu.name) === key);
  if (exact) return exact;
  const group = lunchGroups.find((item) =>
    [item.name, item.searchName, ...(item.aliases || [])].some((alias) => alias && compactName(alias) === key));
  if (group) return menus.find((menu) => menu.id === group.ids[0]) || null;
  return menus.find((menu) => compactName(menu.searchName || "") === key) || null;
}

export function recordedChoiceId(record, menus) {
  const menu = record.menuId && !String(record.menuId).startsWith("manual-")
    ? menus.find((item) => item.id === record.menuId)
    : findRecordedMenu(menus, record.name || "");
  return lunchChoiceId(menu?.lunchRecommendation?.replacementId || menu?.id || record.menuId);
}

export function hasTag(menu, tags) {
  const menuTags = Array.isArray(menu?.tags) ? menu.tags : [];
  return tags.some((tag) => menuTags.includes(tag));
}

export function isColdMenu(menu) {
  return hasTag(menu, COLD_TAGS);
}

export function hasFastSignals(menu) {
  return menu.speed >= 3 || menu.prepMinutes <= 8 || hasTag(menu, FAST_TAGS);
}

export function isFastMenu(menu) {
  return menu.quick === true || hasFastSignals(menu);
}

function isSoupish(menu) {
  return menu.soupLevel > 0 || hasTag(menu, ["soup", "broth", "stew", "ramen", "hotpot"]);
}

export function getMenuBudgetTag(menu) {
  if (PRICE_BUDGET_TAGS.includes(menu?.budget_tag)) return menu.budget_tag;
  if (typeof menu?.price === "number") {
    if (menu.price < 10000) return "가볍게";
    if (menu.price >= 15000) return "오늘은 써도 됨";
    return "평범하게";
  }
  if (menu?.priceLevel === "저렴" || menu?.priceTier === 1) return "가볍게";
  if (menu?.priceLevel === "프리미엄" || menu?.priceTier === 3) return "오늘은 써도 됨";
  return "평범하게";
}

export function getWalletTags(menu) {
  if (Array.isArray(menu?.walletTags) && menu.walletTags.length) return menu.walletTags;

  const budgetTag = getMenuBudgetTag(menu);
  const walletTags = budgetTag === "가볍게" ? ["월급 전"] : ["월급날"];
  if (menu?.budget_tag === "법카" || menu?.keywords?.includes("법카")) walletTags.push("법카");
  return walletTags;
}

export function matchesBudgetFilter(menu, budget) {
  if (budget === "상관없음") return true;
  return getWalletTags(menu).includes(budget);
}

export function isLunchRecommendationEnabled(menu) {
  return menu.lunchRecommendation?.enabled !== false;
}

export function getLunchWeight(menu, filters) {
  if (!isLunchRecommendationEnabled(menu)) return 0;
  const policy = menu.lunchRecommendation;
  if (policy?.restoreOnBudgets?.includes(filters.budget) && matchesBudgetFilter(menu, filters.budget)) return 1;
  return Number.isFinite(policy?.weight) && policy.weight > 0 && policy.weight <= 1 ? policy.weight : 1;
}

function getBudgetScore(budget, menu) {
  const budgetTag = getMenuBudgetTag(menu);
  const walletTags = getWalletTags(menu);

  if (budget === "월급 전") return walletTags.includes("월급 전") ? 110 : -220;
  if (budget === "월급날") {
    if (!walletTags.includes("월급날")) return -80;
    return budgetTag === "오늘은 써도 됨" ? 86 : 58;
  }
  if (budget === "법카") return walletTags.includes("법카") ? 150 : -170;
  return 0;
}

export function matchesStrongMood(menu, mood) {
  if (menu.blockedMoods?.includes(mood) || menu.avoidMoods?.includes(mood)) return false;
  if (mood === "spicy") return menu.spiceLevel >= 2 || hasTag(menu, ["spicy"]);
  if (mood === "soup") return menu.soupLevel >= 1 || isSoupish(menu);
  if (mood === "hangover") return menu.hangoverFit >= 3 || menu.soupLevel >= 2;
  if (mood === "noTime") return isFastMenu(menu);
  if (mood === "diet") {
    return menu.healthy || menu.category === "건강식" || (menu.heaviness <= 1 && (menu.calories || 999) <= 650);
  }
  return true;
}

function applyMoodFilters(menus, filters) {
  const activeMoods = filters.moods || [];
  const unblockedMenus = menus.filter((menu) => {
    if (activeMoods.includes("classic") && !CLASSICS.has(menu.name)) return false;
    return !activeMoods.some((mood) => menu.blockedMoods?.includes(mood));
  });

  return activeMoods.reduce((currentMenus, mood) => {
    if (!STRONG_MOOD_KEYS.includes(mood)) return currentMenus;
    return currentMenus.filter((menu) => matchesStrongMood(menu, mood));
  }, unblockedMenus);
}

export function scoreMenu(menu, filters, options = {}) {
  const feedbackAdjustment = Number(options.feedbackAdjustment) || 0;
  let score = menu.baseLikes / 25 + feedbackAdjustment;

  if (filters.categories.includes(menu.category)) score += 90;
  score += getBudgetScore(filters.budget, menu);

  filters.moods.forEach((mood) => {
    const confidence = Number.isFinite(menu.confidence) ? menu.confidence : 0.75;
    if (menu.recommendedMoods?.includes(mood)) score += 48 * confidence;
    if (menu.blockedMoods?.includes(mood)) score -= 120 * confidence;
    else if (menu.avoidMoods?.includes(mood)) score -= 42;
    if (mood === "spicy") score += menu.spiceLevel >= 2 ? 110 + menu.spiceLevel * 10 : -240;
    if (mood === "soup") score += menu.soupLevel >= 1 ? 80 + menu.soupLevel * 18 : -160;
    if (mood === "hangover") score += menu.hangoverFit * 34 + menu.soupLevel * 12 + (hasTag(menu, ["noodle", "rice"]) ? 12 : 0);
    if (mood === "noTime") score += menu.speed * 34 + (isFastMenu(menu) ? 36 : -80);
    if (mood === "solo") score += menu.soloFit * 18 + (menu.quick ? 8 : 0);
    if (mood === "team") score += menu.teamFit * 18 + (hasTag(menu, ["set", "pizza", "team"]) ? 18 : 0);
    if (mood === "comfort") score += menu.meetingSafe * 14 + (menu.heaviness <= 1 ? 36 : 0) + (menu.healthy ? 18 : 0) - menu.spiceLevel * 36 - (hasTag(menu, ["fried"]) ? 34 : 0);
    if (mood === "safe") score += menu.baseLikes / 9 + (menu.keywords?.includes("실패 낮음") ? 36 : 0) + menu.meetingSafe * 7;
    if (mood === "meeting") score += menu.meetingSafe * 28 - menu.spiceLevel * 24 - menu.heaviness * 12 - (hasTag(menu, ["fish", "fried"]) ? 24 : 0);
    if (mood === "diet") score += (menu.healthy ? 74 : 0) + (menu.category === "건강식" ? 60 : 0) + (menu.heaviness <= 1 ? 48 : -62) + ((menu.calories || 999) <= 650 ? 38 : -42) - (hasTag(menu, ["fried"]) ? 64 : 0) - (menu.heaviness >= 3 ? 80 : 0);
    if (mood === "sleepy") score += menu.spiceLevel * 16 + (hasTag(menu, ["curry", "fresh"]) ? 26 : 0) + (menu.keywords?.includes("가벼움") ? 14 : 0);
    if (mood === "rainy") score += menu.soupLevel * 28 + (hasTag(menu, ["noodle"]) ? 18 : 0) + (menu.spiceLevel >= 2 ? 8 : 0) - (isColdMenu(menu) ? 64 : 0);
  });

  // Lunch frequency is applied once, when drawing, not as a second taste penalty.
  return score;
}

export function hasActiveFilters(filters) {
  return filters.categories.length > 0 || filters.moods.length > 0 || filters.budget !== "상관없음";
}

export function getCandidateMenus(menus, filters, options = {}) {
  const lunchMenus = menus.filter(isLunchRecommendationEnabled);
  const categoryFiltered = filters.categories.length
    ? lunchMenus.filter((menu) => filters.categories.includes(menu.category))
    : lunchMenus;
  const budgetFiltered = categoryFiltered.filter((menu) => matchesBudgetFilter(menu, filters.budget));
  const pool = applyMoodFilters(budgetFiltered, filters);
  const score = options.scoreMenu || ((menu) => scoreMenu(menu, filters));

  // Filter recipes first, then give each lunch one ticket, not one per topping.
  const choices = new Map();
  const matchTaste = filters.moods.some((mood) => mood !== "classic");
  for (const menu of pool) {
    const group = groupsById.get(menu.id);
    const id = lunchChoiceId(menu.id);
    const choice = group ? {
      ...menu, id, name: group.name, searchName: group.searchName || group.name,
      exampleId: menu.id, exampleName: menu.name,
    } : menu;
    const decisionScore = score(choice);
    const previous = choices.get(id);
    if (previous && group) {
      if (matchTaste && decisionScore !== previous.decisionScore) {
        if (decisionScore < previous.decisionScore) continue;
      } else if (group.ids.indexOf(menu.id) >= group.ids.indexOf(previous.exampleId)) continue;
    }
    choices.set(id, { ...choice, decisionScore });
  }
  return [...choices.values()].sort((a, b) => b.decisionScore - a.decisionScore);
}

export function getAvailableCandidates(candidates, { skippedIds = [], recentIds = [], historyIds = [], currentId } = {}) {
  const skipped = new Set(skippedIds);
  const eligible = candidates.filter((menu) => !skipped.has(menu.id));
  const others = eligible.filter((menu) => menu.id !== currentId);
  if (!others.length) return eligible;
  const eaten = new Set(historyIds);
  const notEaten = others.filter((menu) => !eaten.has(menu.id));
  const pool = notEaten.length ? notEaten : others;
  const recent = new Set(recentIds);
  const fresh = pool.filter((menu) => !recent.has(menu.id));
  if (fresh.length) return fresh;

  // Small pools eventually run out. Reopen the oldest half, not yesterday's
  // lunch or the most recent rerolls. recentIds is ordered newest first.
  const byAge = [...pool].sort((a, b) => recentIds.indexOf(b.id) - recentIds.indexOf(a.id));
  return byAge.slice(0, Math.ceil(byAge.length / 2));
}

export function pickRecommendation(candidates, activeFilters, options = {}) {
  const eligible = candidates.filter(isLunchRecommendationEnabled);
  if (!eligible.length) return null;
  const random = options.random || Math.random;
  // Category, budget and collection already limit the pool. Only rank for a taste preference.
  const ranked = activeFilters.moods.some((mood) => mood !== "classic");
  const bestScore = ranked ? Math.max(...eligible.map((menu) => menu.decisionScore || 0)) : 0;
  // About one explicit mood match (48 points) gives four times the odds.
  // Hard constraints have already been applied; similar fits get similar chances.
  const weightedMenus = eligible.map((menu) => {
    const affinity = ranked ? 2 ** (((menu.decisionScore || 0) - bestScore) / 24) : 1;
    return { menu, weight: affinity * getLunchWeight(menu, activeFilters) };
  });
  const totalWeight = weightedMenus.reduce((sum, item) => sum + item.weight, 0);
  let cursor = random() * totalWeight;

  for (const item of weightedMenus) {
    cursor -= item.weight;
    if (cursor < 0) return item.menu;
  }
  return eligible[eligible.length - 1];
}

function countSharedValues(left = [], right = []) {
  const rightValues = new Set(right);
  return left.filter((value) => rightValues.has(value)).length;
}

// These generic labels are common even on unrelated dishes (e.g. rice and vegetables).
const GENERIC_INGREDIENTS = new Set(["밥", "쌀", "채소", "대파", "양파"]);
function dishFamily(menu) {
  if (hasTag(menu, ["hotpot"])) return "전골";
  return menu.name.match(/짬뽕|짜장|국밥|칼국수|우동|라멘|비빔밥|김밥|떡볶이|돈카츠|버거|피자|포케|샌드위치|샐러드|파스타|볶음밥|마요덮밥|찌개|전골|만두/)?.[0];
}

function scoreSimilarMenu(menu, featuredMenu, filters) {
  const sharedTags = countSharedValues(menu.tags, featuredMenu.tags);
  const sharedIngredients = countSharedValues(menu.ingredients?.filter((item) => !GENERIC_INGREDIENTS.has(item)), featuredMenu.ingredients);
  let score = sharedTags * 14 + sharedIngredients * 12;

  const family = dishFamily(menu);
  if (family && family === dishFamily(featuredMenu)) score += 32;
  if (hasTag(menu, ["hotpot"]) !== hasTag(featuredMenu, ["hotpot"])) score -= 24;
  if (menu.category === featuredMenu.category) score += 26;
  if ((menu.soupLevel > 0) === (featuredMenu.soupLevel > 0)) score += 22;
  if (isColdMenu(menu) !== isColdMenu(featuredMenu)) score -= 48;
  const budget = getMenuBudgetTag(menu);
  const targetBudget = getMenuBudgetTag(featuredMenu);
  if (budget === targetBudget) score += 16;
  if (budget === "오늘은 써도 됨" && targetBudget === "가볍게") score -= 40;
  if (menu.spicy === featuredMenu.spicy) score += 10;
  if (menu.healthy === featuredMenu.healthy) score += 8;
  if (menu.quick === featuredMenu.quick) score += 6;
  if (menu.meat === featuredMenu.meat) score += 5;

  return score + menu.baseLikes / 100 + Math.log2(getLunchWeight(menu, filters)) * 16;
}

export function getSimilarMenus(menus, featuredMenu, recent, filters = {}) {
  if (!featuredMenu) return [];

  const ranked = menus.filter((menu) => menu.id !== featuredMenu.id)
    .map((menu) => ({ ...menu, similarScore: scoreSimilarMenu(menu, featuredMenu, filters) }))
    .sort((a, b) => Number(recent.has(a.id)) - Number(recent.has(b.id)) || b.similarScore - a.similarScore);

  // Offer one close match and one different direction within the same filters.
  if (ranked.length < 3 || !dishFamily(ranked[0])) return ranked.slice(0, 2);
  const other = ranked.find((menu) => dishFamily(menu) !== dishFamily(ranked[0]) && !recent.has(menu.id));
  return [ranked[0], other || ranked[1]];
}
