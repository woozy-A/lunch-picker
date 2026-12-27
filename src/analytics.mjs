const site = "https://woozy-a.github.io/lunch-picker/";

// Never pass a profile, history record, URL query or user-entered text to the tag.
export function createLunchAnalytics(browser, measurementId) {
  const enabled = /^G-[A-Z0-9]{4,20}$/.test(measurementId)
    && browser.location.href.startsWith(site);
  const consentKey = `babpick-analytics-v1:${measurementId}`;
  const disableKey = `ga-disable-${measurementId}`;
  const catalog = new Map();
  let consent = null;
  let started = false;
  let rerolls = 0;

  function readConsent() {
    if (!enabled) return null;
    try {
      const value = browser.localStorage.getItem(consentKey);
      return value === "yes" || value === "no" ? value : null;
    } catch {
      return null;
    }
  }

  function tag() {
    browser.dataLayer.push(arguments);
  }

  function start() {
    if (started) return;
    const doc = browser.document;
    browser.dataLayer ||= [];
    tag("consent", "default", {
      analytics_storage: "granted", ad_storage: "denied",
      ad_user_data: "denied", ad_personalization: "denied",
    });
    tag("js", new Date());
    tag("config", measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_prefix: "babpick",
      cookie_path: "/lunch-picker/",
      page_location: site,
      page_referrer: doc.referrer ? new URL(doc.referrer).origin : "",
    });
    const script = doc.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    doc.head.append(script);
    started = true;
  }

  function applyConsent(value) {
    if (!enabled || value === consent) return;
    consent = value;
    rerolls = 0;
    browser[disableKey] = consent !== "yes";
    if (consent === "yes") {
      try {
        start();
      } catch {
        // A blocked analytics tag must not interrupt lunch selection.
        browser[disableKey] = true;
      }
    }
  }

  function send(event, params) {
    if (!started || consent !== "yes" || browser[disableKey]) return;
    try {
      tag("event", event, params);
    } catch {
      // Analytics is optional even when browser extensions block the queue.
    }
  }

  function menuEvent(event, id, extra) {
    const menu = catalog.get(id);
    if (menu) send(event, { ...menu, ...extra });
  }

  return {
    enabled,
    readConsent,
    subscribe(notify) {
      if (!enabled) return;
      function sync() {
        applyConsent(readConsent());
        notify(consent);
      }
      function onStorage(event) {
        if (event.key === consentKey || event.key === null) sync();
      }
      sync();
      browser.addEventListener("storage", onStorage);
      return () => browser.removeEventListener("storage", onStorage);
    },
    choose(allowed) {
      if (!enabled) return null;
      const value = allowed ? "yes" : "no";
      try {
        browser.localStorage.setItem(consentKey, value);
      } catch {
        // Respect the choice for this page even without persistent storage.
      }
      applyConsent(value);
      return value;
    },
    setCatalog(choices) {
      if (!enabled) return;
      for (const { id, name } of choices) {
        catalog.set(id, { menu_id: id, menu_name: name });
      }
    },
    shown(id) { menuEvent("menu_shown", id); },
    reroll(id) {
      if (consent !== "yes" || !catalog.has(id)) return;
      rerolls += 1;
      menuEvent("menu_reroll", id);
    },
    reject(id) { menuEvent("menu_reject", id); },
    nearby(id) { menuEvent("nearby_search", id); },
    decide(id, previousId) {
      if (id === previousId || !catalog.has(id)) return;
      menuEvent("menu_decision", id, {
        decision_type: previousId ? "change" : "first",
        reroll_count: rerolls,
      });
      rerolls = 0;
    },
    filters(options, source) {
      send("filter_applied", { filter_source: source });
      for (const option of options) send("filter_option", { filter_option: option });
    },
  };
}
