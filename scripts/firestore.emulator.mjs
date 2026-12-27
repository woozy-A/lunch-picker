import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { assertFails, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, setLogLevel } from "firebase/firestore";
import { createLunchStore } from "../src/firestore.mjs";

let env;
const day = "2026-12-21";
const meal = { menuId: "kimchi", name: "김치찌개", category: "한식", restaurantName: "첫 식당",
  decidedAt: "2026-12-21T03:00:00.000Z", moodLabels: ["매운 걸로"], budgetMode: "월급 전",
  location: { latitude: 37, longitude: 127 }, locationLabel: "개인 위치", anonymousId: "local", nickname: "비공개" };
const path = (db, id) => doc(db, "users", id, "meals", day);
const connect = (id) => env.authenticatedContext(id).firestore();
before(async () => {
  setLogLevel("silent");
  env = await initializeTestEnvironment({
    projectId: "demo-babpick",
    firestore: { host: "127.0.0.1", port: 8088, rules: readFileSync("firestore.rules", "utf8") },
  });
});
after(async () => { await env?.cleanup(); });

test("only an owner can access the profile and meals; extra fields and paths are blocked", async () => {
  const id = "owner-" + Date.now();
  const db = connect(id);
  const owner = createLunchStore(db, id);
  await owner.saveNickname("점심러");
  await owner.replaceMeal(day, meal);
  const data = (await getDoc(path(db, id))).data();
  assert.equal(data.restaurantName, meal.restaurantName);
  assert.deepEqual(Object.keys(data).sort(), ["budgetMode", "category", "decidedAt", "menuId",
    "moodLabels", "name", "restaurantName", "source", "version"]);
  for (const other of [connect("other"), env.unauthenticatedContext().firestore()]) {
    const profile = doc(other, "users", id);
    await assertFails(getDoc(profile));
    await assertFails(setDoc(profile, { nickname: "타인", version: "a".repeat(20) }));
    await assertFails(deleteDoc(profile));
    await assertFails(getDoc(path(other, id)));
    await assertFails(getDocs(collection(profile, "meals")));
    await assertFails(setDoc(path(other, id), { ...data, version: "b".repeat(20) }));
    await assertFails(deleteDoc(path(other, id)));
  }
  await assertFails(getDocs(collection(db, "users")));
  await assertFails(setDoc(doc(db, "users", id, "meals", "invalid"), data));
  await assertFails(setDoc(doc(db, "users", id, "unknown", day), data));
  await assertFails(setDoc(doc(db, "users", id), { nickname: "a".repeat(17), version: "a".repeat(20) }));
  for (const invalid of [{ location: meal.location }, { email: "test@example.com" }, { name: "" },
    { moodLabels: ["임의 값"] }, { restaurantName: 12 }, { version: data.version }]) {
    await assertFails(setDoc(path(db, id), { ...data, version: "a".repeat(20), ...invalid }));
  }
});

test("another client receives profile, replacement, deletion and undo; stale writes cannot win", async () => {
  const id = "devices-" + Date.now();
  const a = createLunchStore(connect(id), id);
  const b = createLunchStore(connect(id), id);
  let latest;
  const off = b.subscribe((snapshot) => { latest = snapshot; }, () => {});
  try {
    const nicknameVersion = await a.saveNickname("점심");
    const first = await a.replaceMeal(day, meal);
    await waitFor(() => latest?.history[0]?.version === first && latest.profile?.nickname === "점심");
    await b.saveNickname("맛점", nicknameVersion);
    await assert.rejects(a.saveNickname("이전", nicknameVersion), { code: "stale-record" });
    const next = await a.replaceMeal(day, { ...meal, name: "비빔밥" }, first);
    await waitFor(() => latest.history[0]?.name === "비빔밥" && latest.profile?.nickname === "맛점");
    assert.equal(latest.history.length, 1);
    await assert.rejects(b.replaceMeal(day, null, first), { code: "stale-record" });
    await a.replaceMeal(day, null, next);
    await waitFor(() => !latest.history.length);
    await b.replaceMeal(day, meal);
    await waitFor(() => latest.history[0]?.name === "김치찌개");
    assert.notEqual(latest.history[0].version, first);
  } finally {
    off();
  }
});

test("import is explicit, strips restaurant and location, and never replaces a saved day", async () => {
  const id = "import-" + Date.now();
  const db = connect(id);
  const owner = createLunchStore(db, id);
  const saved = await owner.replaceMeal(day, meal);
  const records = [day, "2026-12-22"].map((date) => ({ ...meal, date }));
  assert.equal(await owner.importMissing(records, "guest-import"), 1);
  assert.equal(await owner.importMissing(records, "guest-import"), 0);
  assert.equal((await getDoc(path(db, id))).data().version, saved);
  const imported = (await getDoc(doc(db, "users", id, "meals", "2026-12-22"))).data();
  assert.equal(imported.restaurantName, "");
  assert.equal(imported.source, "guest-import");
  assert.equal(imported.location, undefined);
  assert.deepEqual(imported.moodLabels, []);
});

async function waitFor(condition) {
  const until = Date.now() + 6000;
  while (!condition()) {
    assert.ok(Date.now() < until, "no matching server snapshot");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
