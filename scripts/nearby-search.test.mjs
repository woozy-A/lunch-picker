import assert from "node:assert/strict";
import { test } from "node:test";
import { locateForSearch, menuMapUrl, searchNearby } from "../src/nearbySearch.mjs";

const menu = { name: "추어탕", searchName: "추어탕 한식" };
const cityHall = { coords: { latitude: 37.5665, longitude: 126.978, accuracy: 12 }, timestamp: 123456 };

function lookup() {
  const calls = [];
  const tab = new EventTarget();
  tab.setTimeout = (callback, ms) => { tab.expire = callback; tab.ms = ms; };
  tab.clearTimeout = () => { tab.cleared = true; };
  tab.navigator = { geolocation: { getCurrentPosition(ok, fail, options) {
    Object.assign(tab, { ok, fail, options });
  } } };
  const request = locateForSearch(tab, (location) => calls.push(location));
  return { tab, request, calls };
}

test("search uses the map search name, recent browser fixes and a projected Naver center", () => {
  const { tab, calls } = lookup();
  assert.equal(tab.options.enableHighAccuracy, false);
  assert.equal(tab.options.maximumAge, 300000);
  assert.equal(tab.options.timeout, tab.ms);
  tab.ok(cityHall);
  tab.expire();
  assert.equal(tab.cleared, true);
  assert.equal(calls.length, 1);
  assert.equal(Date.parse(calls[0].capturedAt), cityHall.timestamp);
  const url = new URL(menuMapUrl(menu, calls[0]));
  assert.equal(decodeURIComponent(url.pathname), "/p/search/추어탕 한식");
  assert.equal(url.searchParams.get("c"), "14135126,4518367,15,0,0,0,dh");
});

test("slow permission, manual skip and denial each open just one search without coordinates", () => {
  for (const action of ["expire", "skip", "fail"]) {
    const { tab, request, calls } = lookup();
    assert.equal(tab.ms, 3000);
    if (action === "skip") request.skip();
    else tab[action]();
    tab.ok(cityHall);
    tab.fail();
    assert.deepEqual(calls, [null]);
    assert.equal(menuMapUrl(menu, calls[0]), "https://map.naver.com/p/search/" + encodeURIComponent(menu.searchName));
  }
});

test("leaving the waiting tab or changing accounts cancels the request", () => {
  for (const action of ["leave", "cancel"]) {
    const { tab, request, calls } = lookup();
    if (action === "leave") tab.dispatchEvent(new Event("pagehide"));
    else request.cancel();
    tab.ok(cityHall);
    tab.expire();
    assert.deepEqual(calls, [undefined]);
  }
});

test("a blocked popup offers manual search without requesting the original tab's location", () => {
  const results = [];
  searchNearby({ open: () => null }, menu, outcome => results.push(outcome));
  assert.deepEqual(results, ["blocked"]);
});
