const DB_NAME = "ruankaoPracticeDb";
const DB_VERSION = 3;

export const stores = {
  attempts: "attempts",
  questionBookmarks: "bookmarks",
  meta: "meta",
  contentState: "contentState",
  learningEvents: "learningEvents",
};

export function openStudyDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(stores.attempts)) {
        const attempts = db.createObjectStore(stores.attempts, { keyPath: "id", autoIncrement: true });
        attempts.createIndex("questionId", "questionId", { unique: false });
        attempts.createIndex("answeredAt", "answeredAt", { unique: false });
        attempts.createIndex("correct", "correct", { unique: false });
      }
      if (!db.objectStoreNames.contains(stores.questionBookmarks)) {
        const bookmarks = db.createObjectStore(stores.questionBookmarks, { keyPath: "questionId" });
        bookmarks.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(stores.meta)) db.createObjectStore(stores.meta, { keyPath: "key" });
      if (!db.objectStoreNames.contains(stores.contentState)) {
        const content = db.createObjectStore(stores.contentState, { keyPath: "id" });
        content.createIndex("kind", "kind", { unique: false });
        content.createIndex("updatedAt", "updatedAt", { unique: false });
        content.createIndex("chapterId", "chapterId", { unique: false });
        content.createIndex("topicId", "topicId", { unique: false });
      }
      if (!db.objectStoreNames.contains(stores.learningEvents)) {
        const events = db.createObjectStore(stores.learningEvents, { keyPath: "id", autoIncrement: true });
        events.createIndex("type", "type", { unique: false });
        events.createIndex("occurredAt", "occurredAt", { unique: false });
        events.createIndex("chapterId", "chapterId", { unique: false });
        events.createIndex("topicId", "topicId", { unique: false });
      }
    };
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export async function getAll(storeName) {
  const db = await openStudyDb();
  return requestResult(db.transaction(storeName, "readonly").objectStore(storeName).getAll());
}

export async function getRecord(storeName, key) {
  const db = await openStudyDb();
  return requestResult(db.transaction(storeName, "readonly").objectStore(storeName).get(key));
}

export async function putRecord(storeName, value) {
  const db = await openStudyDb();
  await requestResult(db.transaction(storeName, "readwrite").objectStore(storeName).put(value));
  return value;
}

export async function addEvent(event) {
  const db = await openStudyDb();
  return requestResult(db.transaction(stores.learningEvents, "readwrite").objectStore(stores.learningEvents).add({
    ...event,
    occurredAt: event.occurredAt || new Date().toISOString(),
  }));
}

export async function removeRecord(storeName, key) {
  const db = await openStudyDb();
  return requestResult(db.transaction(storeName, "readwrite").objectStore(storeName).delete(key));
}

export async function toggleContentState(kind, id, payload = {}) {
  const key = `${kind}:${id}`;
  const current = await getRecord(stores.contentState, key);
  if (current) {
    await removeRecord(stores.contentState, key);
    return false;
  }
  await putRecord(stores.contentState, { id: key, kind, targetId: id, ...payload, updatedAt: new Date().toISOString() });
  return true;
}

export async function migrateLegacyState() {
  const marker = await getRecord(stores.meta, "main-site-migration-v1");
  if (marker) return;
  const safeJson = (key) => {
    try { return JSON.parse(localStorage.getItem(key) || "{}"); } catch { return {}; }
  };
  const dashboard = safeJson("ruankao-study-dashboard-v1");
  const library = safeJson("ruankao-study-library-v1");
  const training = safeJson("ruankao-study-training-v1");
  for (const pageId of library.savedPages || []) {
    await putRecord(stores.contentState, { id: `material-bookmark:${pageId}`, kind: "material-bookmark", targetId: pageId, updatedAt: new Date().toISOString() });
  }
  for (const chapterId of dashboard.masteredChapters || []) {
    await putRecord(stores.contentState, { id: `manual-mastery:${chapterId}`, kind: "manual-mastery", targetId: String(chapterId), chapterId: Number(chapterId), updatedAt: new Date().toISOString() });
  }
  for (const [recallId, rating] of Object.entries(training.recallRatings || {})) {
    await putRecord(stores.contentState, { id: `recall:${recallId}`, kind: "recall", targetId: recallId, ...rating, updatedAt: rating.reviewedAt || new Date().toISOString() });
  }
  await putRecord(stores.meta, { key: "main-site-migration-v1", migratedAt: new Date().toISOString() });
}
