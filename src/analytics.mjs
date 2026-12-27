const site = "https://woozy-a.github.io/lunch-picker/";
const cookiePath = "/lunch-picker/";
const denied = {
  analytics_storage: "denied", ad_storage: "denied",
  ad_user_data: "denied", ad_personalization: "denied",
};

function clearAnalyticsCookies(doc) {
  try {
    // Other WoozyLab apps share this host. Only remove Babpick's GA cookies.
    for (const entry of doc.cookie.split(";")) {
      const name = entry.trim().split("=")[0];
      if (/^babpick_+ga(?:_[\w-]+)?$/.test(name)) {
        doc.cookie = `${name}=; Max-Age=0; Path=${cookiePath}; Secure`;
      }
    }
  } catch {
    // Cookie access may be blocked independently of local storage.
  }
}

// Never pass a profile, history record, URL query or user-entered text to the tag.
export function createLunchAnalytics(browser, measurementId) {
  const enabled = /^G-[A-Z0-9]{4,20}$/.test(measurementId)
    && browser.location.href.startsWith(site);
  // Ask again if a visitor previously consented only to the original app events.
  const consentKey = `babpick-analytics-v2:${measurementId}`;
  const disableKey = `ga-disable-${measurementId}`;
  const catalog = new Map();
  let consent = null;
  let scriptState = "idle";
  let configured = false;
  const pending = [];
  let rerolls = 0;
  if (enabled) browser[disableKey] = true;

  function readConsent() {
    if (!enabled) return null;
    try {
      const value = browser.localStorage.getItem(consentKey);
      if (value === null && browser.localStorage.getItem(`babpick-analytics-v1:${measurementId}`) === "no") return "no";
      return value === "yes" || value === "no" ? value : null;
    } catch {
      return null;
    }
  }

  function tag() {
    browser.dataLayer.push(arguments);
  }

  function activate() {
    if (consent !== "yes" || scriptState !== "ready") return;
    browser[disableKey] = false;
    tag("consent", "update", { analytics_storage: "granted" });
    if (configured) return;
    const doc = browser.document;
    tag("js", new Date());
    tag("config", measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_prefix: "babpick",
      cookie_domain: "none",
      cookie_path: cookiePath,
      page_location: site,
      page_referrer: doc.referrer ? new URL(doc.referrer).origin : "",
    });
    configured = true;
    for (const [event, params] of pending.splice(0)) send(event, params);
  }

  function stop() {
    // Enhanced measurement runs outside send(), so block the whole stream first.
    browser[disableKey] = true;
    pending.length = 0;
    if (configured) tag("consent", "update", { ...denied });
  }

  function start() {
    if (scriptState === "ready") return activate();
    if (scriptState === "loading") return;
    browser.dataLayer ||= [];
    tag("consent", "default", { ...denied });
    const doc = browser.document;
    const script = doc.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    script.onload = () => {
      scriptState = "ready";
      // Consent can be withdrawn while the library is still downloading.
      try {
        activate();
      } catch {
        browser[disableKey] = true;
        pending.length = 0;
      }
    };
    script.onerror = () => {
      scriptState = "idle";
      pending.length = 0;
    };
    scriptState = "loading";
    doc.head.append(script);
  }

  function applyConsent(value) {
    if (!enabled || value === consent) return;
    consent = value;
    rerolls = 0;
    try {
      if (consent === "yes") start();
      else stop();
    } catch {
      // A blocked analytics tag must not interrupt lunch selection.
      browser[disableKey] = true;
      if (scriptState === "loading") scriptState = "idle";
    }
    if (consent !== "yes") clearAnalyticsCookies(browser.document);
  }

  function send(event, params) {
    if (consent !== "yes") return;
    if (scriptState === "loading" && pending.length < 50) pending.push([event, params]);
    if (!configured || browser[disableKey]) return;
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
      function onPageShow(event) {
        if (event.persisted) sync();
      }
      sync();
      browser.addEventListener("storage", onStorage);
      browser.addEventListener("pageshow", onPageShow);
      return () => {
        browser.removeEventListener("storage", onStorage);
        browser.removeEventListener("pageshow", onPageShow);
      };
    },
    choose(allowed) {
      if (!enabled) return null;
      const value = allowed ? "yes" : "no";
      try {
        browser.localStorage.setItem(consentKey, value);
      } catch {
        // Don't leave an old grant behind if updating storage failed.
        if (!allowed) {
          try { browser.localStorage.removeItem(consentKey); } catch { /* This page still opts out. */ }
        }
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
