import assert from "node:assert/strict";
import { test } from "node:test";
import { createLunchAnalytics } from "../src/analytics.mjs";

const site = "https://woozy-a.github.io/lunch-picker/";
const id = "G-TEST12345";

function fixture(measurementId = id, href = site) {
  const storage = new Map();
  const scripts = [];
  const listeners = new Set();
  const browser = {
    location: { href },
    document: {
      referrer: "https://example.org/path?name=private",
      createElement: () => ({}),
      head: { append: (node) => scripts.push(node) },
    },
    localStorage: {
      getItem: (key) => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
    },
    addEventListener: (_, handler) => listeners.add(handler),
    removeEventListener: (_, handler) => listeners.delete(handler),
  };
  const analytics = createLunchAnalytics(browser, measurementId);
  analytics.setCatalog([
    { id: "kimchi", name: "김치찌개", restaurantName: "private", latitude: 37 },
    { id: "rice", name: "솥밥", exampleName: "스테이크 솥밥" },
  ]);
  const events = () => (browser.dataLayer || []).filter(([type]) => type === "event")
    .map(([, name, params]) => [name, params]);
  return { browser, analytics, events, scripts, storage, listeners };
}

test("an absent or invalid ID, local preview and other projects never enable analytics", () => {
  for (const args of [[""], ["not-an-id"], [id, "http://127.0.0.1:4173/"], [id, "https://woozy-a.github.io/WoozyLab/"]]) {
    const { analytics, scripts, storage, browser } = fixture(...args);
    assert.equal(analytics.enabled, false);
    analytics.subscribe(() => {});
    analytics.choose(true);
    analytics.shown("rice");
    assert.equal(storage.size, 0);
    assert.equal(scripts.length, 0);
    assert.equal(browser.dataLayer, undefined);
  }
});

test("no tracking before consent, no pre-consent replay, and no duplicate script on reactivation", () => {
  const { analytics, browser, scripts, events } = fixture(id, site + "?private=1#private");
  analytics.subscribe(() => {});
  analytics.shown("rice");
  analytics.choose(false);
  analytics.reroll("rice");
  assert.equal(browser.dataLayer, undefined);
  assert.equal(scripts.length, 0);
  analytics.choose(true);
  assert.equal(analytics.readConsent(), "yes");
  assert.equal(scripts[0].src, "https://www.googletagmanager.com/gtag/js?id=" + id);
  const [defaults, , config] = browser.dataLayer;
  assert.equal(defaults[2].ad_storage, "denied");
  assert.equal(config[2].page_location, site);
  assert.equal(config[2].page_referrer, "https://example.org");
  analytics.decide("rice", null);
  assert.equal(events()[0][1].reroll_count, 0);
  analytics.choose(false);
  assert.equal(browser["ga-disable-" + id], true);
  analytics.nearby("rice");
  analytics.choose(true);
  assert.equal(scripts.length, 1);
  assert.equal(events().length, 1);
});

test("only catalog fields reach menu events; a repeated save is not a new decision", () => {
  const { analytics, browser, events } = fixture();
  analytics.choose(true);
  analytics.filters(["한식"], "dialog");
  analytics.shown("kimchi");
  analytics.reroll("kimchi");
  analytics.reject("kimchi");
  analytics.decide("rice", null);
  analytics.decide("rice", "rice");
  analytics.nearby("rice");
  analytics.decide("kimchi", "rice");
  analytics.nearby("manual-private");
  analytics.decide("manual-private", "rice");
  assert.deepEqual(events().map(([name]) => name), [
    "filter_applied", "filter_option", "menu_shown", "menu_reroll", "menu_reject",
    "menu_decision", "nearby_search", "menu_decision",
  ]);
  assert.deepEqual(events()[5][1], {
    menu_id: "rice", menu_name: "솥밥", decision_type: "first", reroll_count: 1,
  });
  assert.deepEqual(events()[7][1], {
    menu_id: "kimchi", menu_name: "김치찌개", decision_type: "change", reroll_count: 0,
  });
  assert.doesNotMatch(JSON.stringify(browser.dataLayer), /private|latitude|스테이크/);
});

test("saved consent is respected on load and revocation from another tab stops events", () => {
  const { analytics, browser, scripts, storage, events, listeners } = fixture();
  const values = [];
  storage.set("babpick-analytics-v1:" + id, "yes");
  const unsubscribe = analytics.subscribe((value) => values.push(value));
  assert.equal(scripts.length, 1);
  storage.clear();
  for (const listener of listeners) listener({ key: null });
  assert.deepEqual(values, ["yes", null]);
  assert.equal(browser["ga-disable-" + id], true);
  analytics.shown("rice");
  assert.deepEqual(events(), []);
  unsubscribe();
  assert.equal(listeners.size, 0);
});

test("blocked storage and script loading do not prevent picking lunch", () => {
  const { analytics, browser, events } = fixture();
  Object.defineProperty(browser, "localStorage", { get() { throw new Error("blocked"); } });
  browser.document.head.append = () => { throw new Error("blocked"); };
  assert.equal(analytics.readConsent(), null);
  analytics.subscribe(() => {});
  analytics.choose(true);
  analytics.decide("rice", null);
  assert.deepEqual(events(), []);
});
