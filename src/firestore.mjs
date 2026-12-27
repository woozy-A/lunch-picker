import {
  collection, connectFirestoreEmulator, doc, getFirestore, onSnapshot, runTransaction,
} from "firebase/firestore";

export function openDatabase(app, emulate) {
  const db = getFirestore(app);
  if (emulate) connectFirestoreEmulator(db, "127.0.0.1", 8088);
  return db;
}

// Never spread a local record into Firestore: it may contain coordinates and profile data.
function mealFields(record, version) {
  return {
    version,
    menuId: record.menuId,
    name: record.name,
    category: record.category,
    restaurantName: record.restaurantName || "",
    budgetMode: record.budgetMode || "",
    moodLabels: record.moodLabels || [],
    decidedAt: record.decidedAt || new Date().toISOString(),
    source: record.source || "decision",
  };
}

export function createLunchStore(db, uid) {
  const user = doc(db, "users", uid);
  const meals = collection(user, "meals");
  const nextVersion = () => doc(meals).id;

  function subscribe(onData, onStatus) {
    let closed = false;
    let profile;
    let history;
    const fresh = new Set();
    const unsubscribers = [];
    function stop() {
      closed = true;
      unsubscribers.forEach((off) => off());
    }
    function watch(ref, apply) {
      unsubscribers.push(onSnapshot(ref, { includeMetadataChanges: true }, (snapshot) => {
        if (closed || snapshot.metadata.hasPendingWrites) return;
        if (snapshot.metadata.fromCache) {
          if (fresh.delete(ref)) onStatus("offline");
          return;
        }
        fresh.add(ref);
        apply(snapshot);
        if (fresh.size === 2) {
          onData({ profile, history });
          onStatus("ready");
        }
      }, (error) => {
        if (closed) return;
        stop();
        onStatus(error.code === "permission-denied" ? "denied" : "error");
      }));
    }
    watch(user, (snapshot) => { profile = snapshot.data() || null; });
    watch(meals, (snapshot) => {
      history = snapshot.docs.map((item) => ({ ...item.data(), id: item.id, date: item.id }))
        .sort((a, b) => b.date.localeCompare(a.date));
    });
    return stop;
  }

  // Compare the version actually displayed, even if Firestore retries the transaction.
  function replace(ref, value, expectedVersion) {
    return runTransaction(db, async (tx) => {
      const current = await tx.get(ref);
      if (current.data()?.version !== expectedVersion) {
        throw Object.assign(new Error("Record changed"), { code: "stale-record" });
      }
      if (value) tx.set(ref, value);
      else tx.delete(ref);
      return value?.version;
    });
  }

  async function importMissing(records, source) {
    let count = 0;
    // Import in small transactions. Retrying after an interruption skips committed days.
    for (let i = 0; i < records.length; i += 100) {
      const page = records.slice(i, i + 100);
      count += await runTransaction(db, async (tx) => {
        const snapshots = await Promise.all(page.map((item) => tx.get(doc(meals, item.date))));
        let added = 0;
        snapshots.forEach((snapshot, index) => {
          if (snapshot.exists()) return;
          const { menuId, name, category, decidedAt } = page[index];
          tx.set(snapshot.ref, mealFields({ menuId, name, category, decidedAt, source }, nextVersion()));
          added++;
        });
        return added;
      });
    }
    return count;
  }

  return {
    subscribe,
    importMissing,
    saveNickname: (nickname, expectedVersion) =>
      replace(user, { nickname, version: nextVersion() }, expectedVersion),
    replaceMeal: (day, record, expectedVersion) =>
      replace(doc(meals, day), record ? mealFields(record, nextVersion()) : null, expectedVersion),
  };
}
