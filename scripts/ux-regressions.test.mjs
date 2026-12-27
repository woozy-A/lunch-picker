import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import {
  findRecordedMenu, getAvailableCandidates, getCandidateMenus, getSimilarMenus, pickRecommendation,
  getLunchWeight, lunchChoiceId, recordedChoiceId,
} from "../src/recommendationEngine.mjs";

const source = fs.readFileSync(new URL("../src/mockApi.js", import.meta.url), "utf8")
  .replace('new URL("./data/menus.json", import.meta.url)', 'new URL("http://example.invalid/menus.json")');
const HISTORY_KEY = "lunch-solver-history-v1";
function fixture() {
  const store = new Map();
  let failWrites = false;
  const window = { localStorage: {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      if (failWrites) throw new Error("QuotaExceededError");
      store.set(key, value);
    },
  } };
  vm.runInNewContext(source, { window, URL });
  return { api: window.LunchApp.api, forAccount: window.LunchApp.forAccount, store, failWrites: () => { failWrites = true; } };
}
const menu = { id: "kimchi", name: "김치찌개", category: "한식" };

test("a name-only restaurant search does not reuse old coordinates or region", () => {
  const { api } = fixture();
  api.saveProfile({ location: { latitude: 35, longitude: 129 }, locationLabel: "이전 위치" });
  const record = api.buildLunchRecord(menu, { location: null, regionName: "", source: "restaurant" },
    { regionName: "이전 위치", locationLabel: "이전 위치" });
  assert.equal(record.location, null);
  assert.equal(record.locationLabel, "");
  assert.equal(record.regionName, "");
});

test("Google accounts and guests keep separate profiles, choices, skips and feedback", () => {
  const { api, forAccount, store } = fixture();
  api.saveProfile({ nickname: "비회원" });
  api.saveLunchDecision(menu);
  api.saveFeedback(menu.id, { verdict: "accepted" });
  api.saveSkippedMenuIds(["udon"]);
  const guest = store.get(HISTORY_KEY);
  const first = forAccount("one");
  const second = forAccount("two");
  first.saveProfile({ nickname: "첫째" });
  first.saveFeedback(menu.id, { verdict: "rejected" });
  first.saveSkippedMenuIds([menu.id]);
  first.saveLunchDecision({ id: "udon", name: "우동", category: "일식" });
  assert.equal(second.getLunchHistory().length, 0);
  assert.equal(second.getProfile(), null);
  assert.equal(second.getFeedback(menu.id).verdict, "");
  assert.equal(second.getSkippedMenuIds().length, 0);
  const restored = forAccount("one");
  assert.equal(restored.getProfile().nickname, "첫째");
  assert.equal(restored.getFeedback(menu.id).verdict, "rejected");
  assert.deepEqual([...restored.getSkippedMenuIds()], [menu.id]);
  assert.equal(restored.getLunchHistory()[0].name, "우동");
  assert.equal(store.get(HISTORY_KEY), guest);
  assert.equal(api.getProfile().nickname, "비회원");
  assert.equal(api.getFeedback(menu.id).verdict, "accepted");
  assert.deepEqual([...api.getSkippedMenuIds()], ["udon"]);
});

test("guest import only copies meals on missing dates, without profile, restaurant or location", () => {
  const { api, forAccount, store } = fixture();
  api.saveProfile({ nickname: "비회원", location: { latitude: 35, longitude: 129 } });
  api.saveRestaurantSelection(menu, { restaurantName: "테스트", date: "2026-06-01" });
  api.saveLunchDecision(menu, { date: "2026-06-02" });
  const guest = store.get(HISTORY_KEY);
  const account = forAccount("one");
  account.saveLunchDecision({ id: "udon", name: "우동", category: "일식" }, { date: "2026-06-02" });
  assert.equal(account.importGuestMeals(), 1);
  assert.equal(account.importGuestMeals(), 0);
  const history = account.getLunchHistory();
  assert.equal(history.length, 2);
  assert.equal(history.find((r) => r.date === "2026-06-02").name, "우동");
  const imported = history.find((r) => r.date === "2026-06-01");
  assert.equal(imported.name, menu.name);
  assert.deepEqual(Object.keys(imported).sort(), ["category", "date", "decidedAt", "id", "menuId", "name", "source"]);
  assert.equal(account.getProfile(), null);
  assert.equal(store.get(HISTORY_KEY), guest);
  assert.equal(forAccount("two").getLunchHistory().length, 0);
});

test("a failed import preserves both the guest and the signed-in history", () => {
  const { api, forAccount, store, failWrites } = fixture();
  api.saveLunchDecision(menu, { date: "2026-06-01" });
  const account = forAccount("one");
  account.saveLunchDecision(menu, { date: "2026-06-02" });
  const before = new Map(store);
  failWrites();
  assert.throws(() => account.importGuestMeals());
  assert.deepEqual(store, before);
});

test("category, budget and classics allow every matching dish, even past rank eight", () => {
  const menus = JSON.parse(fs.readFileSync(new URL("../src/data/menus.json", import.meta.url), "utf8"));
  for (const preset of [{ categories: ["한식"] }, { budget: "월급 전" }, { moods: ["classic"] }]) {
    const filters = { categories: [], moods: [], budget: "상관없음", ...preset };
    const pool = getCandidateMenus(menus, filters);
    assert.ok(pool.length > 8);
    if (preset.moods) {
      assert.equal(pool.length, 14);
      assert.ok(pool.some((item) => item.name === "백반정식"));
      assert.ok(pool.every((item) => [item.imageUrl, ...(item.imageUrls || []).map((entry) => entry.url)]
        .some((url) => url?.startsWith("./assets/menu"))));
    }
    const total = pool.reduce((sum, item) => sum + getLunchWeight(item, filters), 0);
    let cursor = 0;
    for (const item of pool) {
      const weight = getLunchWeight(item, filters);
      const random = () => (cursor + weight / 2) / total;
      assert.equal(pickRecommendation(pool, filters, { random }).id, item.id);
      cursor += weight;
    }
  }
});

test("an empty budget intersection never silently relaxes a filter", () => {
  assert.deepEqual(getCandidateMenus([{ ...menu, walletTags: ["월급 전"] }], {
    categories: ["한식"], moods: ["classic"], budget: "법카",
  }), []);
});

test("the two alternatives offer variety without reviving a recent or skipped choice", () => {
  const menus = JSON.parse(fs.readFileSync(new URL("../src/data/menus.json", import.meta.url), "utf8"));
  const pool = getCandidateMenus(menus, { categories: ["중식"], moods: ["spicy", "hangover"], budget: "상관없음" });
  const pick = pool.find((item) => item.name === "짬뽕");
  const choices = getSimilarMenus(pool, pick, new Set());
  assert.equal(choices.length, 2);
  assert.ok(choices.every((item) => item.id !== pick.id));
  assert.ok(choices.some((item) => !item.name.includes("짬뽕")));
  const [recent, skipped] = choices;
  const next = getSimilarMenus(pool.filter((item) => item.id !== skipped.id), pick, new Set([recent.id]));
  assert.equal(next.length, 2);
  assert.ok(next.every((item) => ![pick.id, recent.id, skipped.id].includes(item.id)));
});

test("lunch alternatives favor a similar meal, budget and serving temperature", () => {
  const menus = JSON.parse(fs.readFileSync(new URL("../src/data/menus.json", import.meta.url), "utf8"));
  const pool = getCandidateMenus(menus, { categories: [], moods: [], budget: "상관없음" });
  const alternatives = (name) => getSimilarMenus(pool, pool.find((m) => m.name === name), new Set());
  const buffet = alternatives("한식뷔페");
  assert.ok(buffet.some((m) => m.name === "백반정식"));
  assert.ok(buffet.every((m) => m.budget_tag !== "오늘은 써도 됨"));
  assert.ok(alternatives("묵밥").every((m) => m.tags.includes("cold") || m.tags.includes("cold-soup")));
  assert.ok(alternatives("닭칼국수").some((m) => m.name === "칼국수"));
  assert.ok(alternatives("만두전골").some((m) => m.tags.includes("hotpot")));
});

test("narrow rerolls return older options before repeating a recent draw or meal", () => {
  const ids = ["curr", "last", "older", "oldest", "yesterday", "rejected"];
  const pool = ids.map((id) => ({ id }));
  const options = {
    currentId: "curr", recentIds: ids.slice(0, 4),
    historyIds: ["yesterday"], skippedIds: ["rejected"],
  };
  assert.deepEqual(getAvailableCandidates(pool, options).map((item) => item.id), ["oldest", "older"]);
  assert.deepEqual(getAvailableCandidates([...pool, { id: "fresh" }], options), [{ id: "fresh" }]);
  assert.deepEqual(getAvailableCandidates([pool[0], pool[4]], options), [pool[4]]);
});

test("equal mood scores have equal odds, even beyond eight, and a stronger match is favored", () => {
  const pool = Array.from({ length: 10 }, (_, i) => ({ id: i, decisionScore: i === 0 ? 48 : 0 }));
  const filters = { categories: [], moods: ["solo"], budget: "상관없음" };
  const counts = Array(pool.length).fill(0);
  for (let i = 0; i < 130; i++) {
    const choice = pickRecommendation(pool, filters, { random: () => (i + 0.5) / 130 });
    counts[choice.id]++;
  }
  assert.deepEqual(counts, [40, ...Array(9).fill(10)]);
});

test("explicit rejections survive every repetition fallback", () => {
  const pool = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(getAvailableCandidates(pool, { skippedIds: ["a"], recentIds: ["a", "b", "c"], currentId: "b" }), [{ id: "c" }]);
  assert.deepEqual(getAvailableCandidates(pool, { skippedIds: ["a", "c"], historyIds: ["b"], currentId: "b" }), [{ id: "b" }]);
  assert.deepEqual(getAvailableCandidates(pool, { skippedIds: ["a", "b", "c"] }), []);
  assert.deepEqual(getAvailableCandidates([], {}), []);
});

test("narrow real-menu reproduction never revives rejected udon", () => {
  const menus = JSON.parse(fs.readFileSync(new URL("../src/data/menus.json", import.meta.url), "utf8"));
  const pool = getCandidateMenus(menus, { categories: ["일식"], moods: ["hangover", "noTime"], budget: "월급날" });
  const udon = pool.find((item) => item.name === "우동");
  assert.equal(udon.exampleName, "니쿠우동");
  assert.equal(udon.searchName, "우동");
  assert.equal(udon.id, lunchChoiceId(udon.exampleId));
  const remaining = getAvailableCandidates(pool, { skippedIds: [udon.id], recentIds: pool.map((item) => item.id) });
  assert.ok(remaining.length);
  assert.ok(remaining.every((item) => item.id !== udon.id));
});

test("a restaurant choice gets one ticket across filters, irrespective of topping count", () => {
  const menus = JSON.parse(fs.readFileSync(new URL("../src/data/menus.json", import.meta.url), "utf8"));
  const groups = JSON.parse(fs.readFileSync(new URL("../src/data/lunchGroups.json", import.meta.url), "utf8"));
  for (const filter of [{}, { moods: ["diet"] }, { moods: ["spicy"] }, { budget: "법카" }, { categories: ["건강식"] }]) {
    const filters = { categories: [], budget: "상관없음", moods: [], ...filter };
    const pool = getCandidateMenus(menus, filters);
    for (const group of groups) {
      const variants = menus.filter((m) => group.ids.includes(m.id));
      const matches = variants.filter((m) => getCandidateMenus([m], filters).length);
      const tickets = pool.filter((m) => group.ids.includes(m.id));
      assert.equal(tickets.length, matches.length ? 1 : 0, group.name);
      if (!matches.length) continue;
      const [choice] = tickets;
      assert.equal(choice.name, group.name);
      assert.equal(choice.id, group.ids[0]);
      const example = matches.find((item) => item.id === choice.exampleId);
      assert.equal(choice.imageUrl, example.imageUrl);
      assert.equal(choice.searchName, group.searchName || group.name);
      assert.ok(!getSimilarMenus(pool, choice, new Set(), filters).some((m) => m.id === choice.id));
    }
  }
});

test("manual toppings and previous IDs avoid the same restaurant choice without renaming history", () => {
  const menus = JSON.parse(fs.readFileSync(new URL("../src/data/menus.json", import.meta.url), "utf8"));
  const pool = getCandidateMenus(menus, { categories: [], budget: "상관없음", moods: [] });
  const sot = pool.find((m) => m.name === "솥밥");
  assert.equal(findRecordedMenu(menus, "전복 솥밥").id, sot.id);
  assert.equal(findRecordedMenu(menus, "스테이크솥밥").id, sot.id);
  assert.equal(findRecordedMenu(menus, "솥밥 말고 집밥"), null);
  const yesterday = { menuId: "manual-연어솥밥", name: "연어솥밥" };
  const oldLunch = { menuId: "hl-006", name: "참치포케" };
  const historyIds = [yesterday, oldLunch].map((record) => recordedChoiceId(record, menus));
  const skippedIds = [lunchChoiceId("ff-003")];
  const available = getAvailableCandidates(pool, { historyIds, skippedIds });
  assert.ok(!available.some((m) => ["솥밥", "포케", "햄버거세트"].includes(m.name)));
  assert.equal(oldLunch.name, "참치포케");
  assert.equal(yesterday.name, "연어솥밥");
});

test("added dishes keep distinct tastes, budgets and serving temperatures", () => {
  const menus = JSON.parse(fs.readFileSync(new URL("../src/data/menus.json", import.meta.url), "utf8"));
  const draw = (moods = [], budget = "상관없음") => getCandidateMenus(menus, { categories: [], moods, budget });
  const names = draw().map((m) => m.name);
  for (const name of ["솥밥", "오리주물럭", "육회비빔밥", "치킨까스", "고기국수", "초계국수", "두부전골", "비빔밥", "김밥", "키토김밥"]) {
    assert.equal(names.filter((item) => item === name).length, 1, name);
  }
  for (const name of ["난자완스밥", "감바스정식", "탄두리치킨", "치킨텐더세트", "단호박수프", "렌틸수프"]) {
    assert.ok(!names.includes(name), name);
  }
  assert.ok(draw([], "법카").some((m) => m.name === "육회비빔밥"));
  assert.ok(draw(["spicy", "team"]).some((m) => m.name === "오리주물럭"));
  assert.ok(!draw(["solo"]).some((m) => m.name === "오리주물럭"));
  assert.ok(!draw(["noTime"]).some((m) => m.name === "솥밥"));
  assert.ok(draw(["soup"]).find((m) => m.name === "초계국수").tags.includes("cold"));
  assert.ok(!draw(["spicy"]).some((m) => m.name === "굴짬뽕"));
});

test("rejections persist without a 24-menu limit and clear explicitly", () => {
  const { api, store } = fixture();
  const ids = Array.from({ length: 241 }, (_, i) => `menu-${i}`);
  api.saveSkippedMenuIds([...ids, ids[0]]);
  assert.equal(api.getSkippedMenuIds().length, 241);
  api.saveSkippedMenuIds([]);
  assert.equal(api.getSkippedMenuIds().length, 0);
  store.set("babpick-skipped-menus-v1", JSON.stringify({ date: "2000-01-01", ids }));
  assert.equal(api.getSkippedMenuIds().length, 0);
});

test("more than a year of lunch records is preserved", () => {
  const { api } = fixture();
  for (let i = 0; i < 400; i++) {
    api.saveLunchDecision(menu, { date: new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10) });
  }
  assert.equal(api.getLunchHistory().length, 400);
  assert.ok(api.getLunchHistory().some((record) => record.date === "2025-01-01"));
});

test("same-day replacement, deletion and undo preserve other dates and restaurant counts", () => {
  const { api } = fixture();
  const context = { date: "2026-10-15", restaurantName: "점심 식당", regionName: "테스트 지역" };
  const previous = api.saveRestaurantSelection(menu, context);
  api.saveRestaurantSelection(menu, context);
  assert.equal(Object.values(api.getRestaurantStats())[0].count, 1);
  api.saveLunchDecision(menu, { date: "2026-10-14" });
  api.saveLunchDecision({ id: "udon", name: "우동", category: "일식" }, { date: context.date });
  assert.equal(api.getLunchHistory().length, 2);
  assert.equal(Object.keys(api.getRestaurantStats()).length, 0);
  assert.equal(Object.keys(api.getLocalStats()).length, 2);
  api.replaceLunchRecord(context.date, previous);
  assert.equal(Object.values(api.getRestaurantStats())[0].count, 1);
  const deleted = api.replaceLunchRecord(context.date, null);
  assert.equal(api.getLunchHistory().length, 1);
  assert.equal(Object.keys(api.getRestaurantStats()).length, 0);
  api.replaceLunchRecord(context.date, deleted);
  assert.equal(api.getLunchHistory().length, 2);
  assert.equal(Object.values(api.getRestaurantStats())[0].count, 1);
});

test("a failed save or delete leaves existing history intact", () => {
  const { api, store, failWrites } = fixture();
  api.saveLunchDecision(menu, { date: "2026-10-14" });
  const before = store.get(HISTORY_KEY);
  failWrites();
  assert.throws(() => api.saveLunchDecision(menu, { date: "2026-10-15" }));
  assert.throws(() => api.replaceLunchRecord("2026-10-14", null));
  assert.equal(store.get(HISTORY_KEY), before);
  assert.equal(api.getLunchHistory().length, 1);
});

test("free-text meal names round-trip without truncation", () => {
  const { api } = fixture();
  for (const [index, name] of ["김치찌개와 계란말이", "회사 구내식당", "샐러드+샌드위치"].entries()) {
    api.saveLunchDecision({ id: `manual-${index}`, name, category: "직접 입력" }, { date: `2026-10-${index + 10}` });
    assert.equal(api.getLunchHistory()[0].name, name);
  }
});
