const WAIT_MS = 3000;

export function menuMapUrl(menu, location) {
  const query = encodeURIComponent(menu.searchName || menu.name);
  const url = `https://map.naver.com/p/search/${query}`;
  if (!location) return url;
  // Naver's web map center uses Web Mercator meters, not longitude/latitude degrees.
  const radians = Math.PI / 180;
  const x = Math.round(6378137 * location.longitude * radians);
  const y = Math.round(6378137 * Math.asinh(Math.tan(location.latitude * radians)));
  return `${url}?c=${x},${y},15,0,0,0,dh`;
}

export function locateForSearch(target, complete) {
  let settled = false;
  // Browser timeouts exclude time waiting for visibility and permission.
  const timer = target.setTimeout(() => finish(null), WAIT_MS);
  function finish(location) {
    if (settled) return;
    settled = true;
    target.clearTimeout(timer);
    target.removeEventListener("pagehide", cancel);
    complete(location);
  }
  function cancel() {
    finish(undefined);
  }
  target.addEventListener("pagehide", cancel);
  try {
    target.navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => finish({
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: Math.round(coords.accuracy),
        capturedAt: new Date(timestamp).toISOString(),
      }),
      () => finish(null),
      { enableHighAccuracy: false, timeout: WAIT_MS, maximumAge: 5 * 60 * 1000 },
    );
  } catch {
    finish(null);
  }
  return { skip: () => finish(null), cancel };
}

export function searchNearby(browser, menu, onResult) {
  // Reserve a tab during the click, then request permission in that visible tab.
  const tab = browser.open("", "_blank");
  if (!tab) {
    onResult("blocked");
    return;
  }
  const fallback = menuMapUrl(menu);
  try {
    tab.opener = null;
    const doc = tab.document;
    doc.open();
    doc.write(`<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <title>밥픽 · 근처 식당 찾기</title>
    <style>
      body { margin: 0; min-height: 100svh; display: grid; place-items: center; background: #fcfbf8; color: #212521; font: 16px/1.55 system-ui, sans-serif; word-break: keep-all; }
      main { padding: 24px; text-align: center; }
      strong { color: #bf4020; }
      h1 { font-size: 24px; margin: 10px 0; }
      p { margin: 0 0 22px; color: #646862; }
      button { padding: 11px 20px; font: inherit; font-weight: 600; color: white; background: #215e4c; border: 0; border-radius: 7px; cursor: pointer; }
    </style>
  </head>
  <body><main>
    <strong>밥픽</strong>
    <h1><span></span> 근처 식당을 찾고 있어요</h1>
    <p>위치 확인이 늦어지면 메뉴명으로 검색해요.</p>
    <button type="button">위치 없이 바로 검색</button>
  </main></body>
</html>`);
    doc.close();
    doc.querySelector("span").textContent = menu.name;
    const skip = doc.querySelector("button");
    const request = locateForSearch(tab, (location) => {
      if (location === undefined || tab.closed) {
        onResult("cancelled");
        return;
      }
      tab.location.replace(menuMapUrl(menu, location));
      onResult(location ? "nearby" : "name", location);
    });
    skip.addEventListener("click", request.skip);
    return () => {
      request.cancel();
      if (!tab.closed && tab.document === doc) tab.close();
    };
  } catch {
    if (!tab.closed) tab.location.replace(fallback);
    onResult(tab.closed ? "cancelled" : "name");
  }
}
