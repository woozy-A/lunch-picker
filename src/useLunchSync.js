import { useEffect, useRef, useState } from "react";

const EMPTY = { history: [], profile: null };

// App is keyed by uid. An account change unmounts the listener and its pending UI state.
export function useLunchSync(uid) {
  const [data, setData] = useState(EMPTY);
  const [status, setStatus] = useState(uid ? "loading" : "local");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const store = useRef(null);
  const writing = useRef(false);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    let unsubscribe;
    const timer = setTimeout(() => {
      if (active) setStatus("offline");
    }, 7000);
    function changeStatus(next) {
      if (!active) return;
      clearTimeout(timer);
      setStatus(next);
    }
    import("./firebaseAuth.mjs").then((auth) => auth.openLunchStore(uid)).then((client) => {
      if (!active) return;
      store.current = client;
      unsubscribe = client.subscribe(setData, changeStatus);
    }).catch(() => changeStatus("error"));
    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe?.();
      store.current = null;
    };
  }, [uid, attempt]);

  function retry() {
    setError("");
    setStatus("retrying");
    setAttempt((n) => n + 1);
  }

  async function write(action) {
    if (writing.current || status !== "ready") return null;
    const client = store.current;
    writing.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await action(client);
      return store.current === client ? { result } : null;
    } catch (reason) {
      if (reason.code === "stale-record") {
        setError("다른 기기에서 기록이 바뀌었어요. 최신 기록을 확인하고 다시 시도해 주세요.");
      } else {
        setError("저장을 완료하지 못했어요. 연결과 기록을 확인한 뒤 다시 시도해 주세요.");
      }
      return null;
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  const message = {
    retrying: "기록을 다시 불러오고 있어요.",
    denied: "기록에 접근할 수 없어요. 계정과 동기화 설정을 확인해 주세요.",
    offline: "연결이 끊겨 기록을 저장할 수 없어요. 메뉴는 계속 고를 수 있어요.",
    error: "점심 기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.",
  }[status] || error;

  return {
    ...data, status, saving, message, retry, write,
    blocked: Boolean(uid) && (status !== "ready" || saving),
    dismiss: () => setError(""),
  };
}
