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

function committedWrite(db, storeName, operation) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const request = operation(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error || new Error("本地保存已取消"));
    tx.onerror = () => reject(tx.error || new Error("本地保存失败"));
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
  await committedWrite(db, storeName, (store) => store.put(value));
  return value;
}

export async function addEvent(event) {
  const db = await openStudyDb();
  return committedWrite(db, stores.learningEvents, (store) => store.add({
    ...event,
    occurredAt: event.occurredAt || new Date().toISOString(),
  }));
}

/** 写入作答记录（与独立题库共用格式），同时记录学习事件；整批在一个事务中完成。 */
export async function addAttempts(records) {
  const db = await openStudyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([stores.attempts, stores.learningEvents], "readwrite");
    for (const record of records) {
      tx.objectStore(stores.attempts).add(record);
      tx.objectStore(stores.learningEvents).add({
        type: "question-attempt", questionId: record.questionId,
        chapterId: record.chapterId || null, topicId: record.topicId || null,
        correct: Boolean(record.correct), occurredAt: record.answeredAt,
      });
    }
    tx.oncomplete = () => resolve(records);
    tx.onabort = () => reject(tx.error || new Error("作答保存已取消"));
    tx.onerror = () => reject(tx.error || new Error("作答保存失败"));
  });
}

export async function toggleQuestionBookmark(questionId) {
  const current = await getRecord(stores.questionBookmarks, questionId);
  if (current) { await removeRecord(stores.questionBookmarks, questionId); return false; }
  await putRecord(stores.questionBookmarks, { questionId, createdAt: new Date().toISOString() });
  return true;
}

export const TOMBSTONE_KEY = "sync-tombstones";

/** 删除记录；学习记录和收藏题会留下“墓碑”，同步时通知服务器删除。 */
export async function removeRecord(storeName, key) {
  const db = await openStudyDb();
  let tombstone = null;
  if (storeName === stores.contentState) {
    const existing = await getRecord(storeName, key);
    if (existing) tombstone = { key: `cs:${key}`, kind: existing.kind || "unknown", targetId: existing.targetId || null };
  } else if (storeName === stores.questionBookmarks) {
    tombstone = { key: `bm:${key}`, kind: "question-bookmark", targetId: key };
  }
  await committedWrite(db, storeName, (store) => store.delete(key));
  if (tombstone) {
    const list = (await getRecord(stores.meta, TOMBSTONE_KEY))?.value || [];
    await putRecord(stores.meta, { key: TOMBSTONE_KEY, value: [...list.filter((item) => item.key !== tombstone.key), { ...tombstone, deletedAt: new Date().toISOString() }] });
  }
}

/** 同步专用：不产生墓碑的删除。 */
export async function deleteQuietly(storeName, key) {
  const db = await openStudyDb();
  return committedWrite(db, storeName, (store) => store.delete(key));
}

export async function putMany(storeName, values, mode = "put") {
  if (!values.length) return;
  const db = await openStudyDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    for (const value of values) store[mode](value);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error("本地批量保存已取消"));
    tx.onerror = () => reject(tx.error || new Error("本地批量保存失败"));
  });
}

/** 清空本机全部学习数据（切换账号时使用）。 */
export async function clearLocalStudyData() {
  const db = await openStudyDb();
  const names = Object.values(stores);
  await new Promise((resolve, reject) => {
    const tx = db.transaction(names, "readwrite");
    for (const name of names) tx.objectStore(name).clear();
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error("清空失败"));
    tx.onerror = () => reject(tx.error || new Error("清空失败"));
  });
  await putRecord(stores.meta, { key: "main-site-migration-v1", migratedAt: new Date().toISOString() });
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
