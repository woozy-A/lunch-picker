import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { getAvailableCandidates, getCandidateMenus } from "../src/recommendationEngine.mjs";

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
  return { api: window.LunchApp.api, store, failWrites: () => { failWrites = true; } };
}
const menu = { id: "kimchi", name: "김치찌개", category: "한식" };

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
  const udon = pool.find((item) => item.name === "니쿠우동");
  assert.ok(udon);
  const remaining = getAvailableCandidates(pool, { skippedIds: [udon.id], recentIds: pool.map((item) => item.id) });
  assert.ok(remaining.length);
  assert.ok(remaining.every((item) => item.id !== udon.id));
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
