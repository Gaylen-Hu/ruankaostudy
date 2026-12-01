const DB_NAME = "ruankaoPracticeDb";
const DB_VERSION = 3;
const ATTEMPTS_STORE = "attempts";
const BOOKMARKS_STORE = "bookmarks";
const META_STORE = "meta";
const CONTENT_STATE_STORE = "contentState";
const LEARNING_EVENTS_STORE = "learningEvents";

export function openPracticeDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ATTEMPTS_STORE)) {
        const attempts = db.createObjectStore(ATTEMPTS_STORE, { keyPath: "id", autoIncrement: true });
        attempts.createIndex("questionId", "questionId", { unique: false });
        attempts.createIndex("answeredAt", "answeredAt", { unique: false });
        attempts.createIndex("correct", "correct", { unique: false });
      }
      if (!db.objectStoreNames.contains(BOOKMARKS_STORE)) {
        const bookmarks = db.createObjectStore(BOOKMARKS_STORE, { keyPath: "questionId" });
        bookmarks.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(CONTENT_STATE_STORE)) {
        const content = db.createObjectStore(CONTENT_STATE_STORE, { keyPath: "id" });
        content.createIndex("kind", "kind", { unique: false });
        content.createIndex("updatedAt", "updatedAt", { unique: false });
        content.createIndex("chapterId", "chapterId", { unique: false });
        content.createIndex("topicId", "topicId", { unique: false });
      }
      if (!db.objectStoreNames.contains(LEARNING_EVENTS_STORE)) {
        const events = db.createObjectStore(LEARNING_EVENTS_STORE, { keyPath: "id", autoIncrement: true });
        events.createIndex("type", "type", { unique: false });
        events.createIndex("occurredAt", "occurredAt", { unique: false });
        events.createIndex("chapterId", "chapterId", { unique: false });
        events.createIndex("topicId", "topicId", { unique: false });
      }
    };
  });
}

export async function addAttempt(attempt) {
  const db = await openPracticeDb();
  const record = {
    ...attempt,
    answeredAt: attempt.answeredAt || new Date().toISOString(),
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction([ATTEMPTS_STORE, LEARNING_EVENTS_STORE], "readwrite");
    const request = tx.objectStore(ATTEMPTS_STORE).add(record);
    tx.objectStore(LEARNING_EVENTS_STORE).add({
      type: "question-attempt", questionId: record.questionId,
      chapterId: record.chapterId || null, topicId: record.topicId || null,
      correct: Boolean(record.correct), occurredAt: record.answeredAt,
    });
    tx.oncomplete = () => resolve({ ...record, id: request.result });
    tx.onabort = () => reject(tx.error || new Error("作答保存已取消"));
    tx.onerror = () => reject(tx.error || new Error("作答保存失败"));
  });
}

export async function completeExamSession(attempts, session) {
  const db = await openPracticeDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction([ATTEMPTS_STORE, LEARNING_EVENTS_STORE, META_STORE], "readwrite");
    const attemptStore = tx.objectStore(ATTEMPTS_STORE);
    const eventStore = tx.objectStore(LEARNING_EVENTS_STORE);
    for (const attempt of attempts) {
      attemptStore.add(attempt);
      eventStore.add({
        type: "question-attempt", questionId: attempt.questionId,
        chapterId: attempt.chapterId || null, topicId: attempt.topicId || null,
        correct: Boolean(attempt.correct), occurredAt: attempt.answeredAt,
      });
    }
    tx.objectStore(META_STORE).put({ key: "practice-session", value: session });
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error("套卷保存失败"));
    tx.onerror = () => reject(tx.error || new Error("套卷保存失败"));
  });
}

export async function getAttempts() {
  const db = await openPracticeDb();
  return readAll(db, ATTEMPTS_STORE);
}

export async function clearAttempts() {
  const db = await openPracticeDb();
  return clearStore(db, ATTEMPTS_STORE);
}

export async function clearProgressData() {
  const db = await openPracticeDb();
  await clearStore(db, ATTEMPTS_STORE);
  await clearStore(db, BOOKMARKS_STORE);
  for (const item of (await readAll(db, CONTENT_STATE_STORE)).filter((record) => record.kind === "uncertain-question")) await deleteOne(db, CONTENT_STATE_STORE, item.id);
  await deleteOne(db, META_STORE, "practice-session");
}

export async function getPracticeSession() {
  const db = await openPracticeDb();
  return (await readOne(db, META_STORE, "practice-session"))?.value || null;
}

export async function savePracticeSession(value) {
  const db = await openPracticeDb();
  return put(db, META_STORE, { key: "practice-session", value });
}

export async function clearPracticeSession() {
  const db = await openPracticeDb();
  return deleteOne(db, META_STORE, "practice-session");
}

export async function getDraft(kind, id) {
  const db = await openPracticeDb();
  return readOne(db, CONTENT_STATE_STORE, `draft:${kind}:${id}`);
}

export async function saveDraft(kind, id, content) {
  const db = await openPracticeDb();
  return put(db, CONTENT_STATE_STORE, {
    id: `draft:${kind}:${id}`, kind: "draft", draftKind: kind, targetId: id,
    content, updatedAt: new Date().toISOString(),
  });
}

export async function getDrafts() {
  const db = await openPracticeDb();
  return (await readAll(db, CONTENT_STATE_STORE)).filter((item) => item.kind === "draft");
}

export async function getUncertainQuestions() {
  const db = await openPracticeDb();
  return (await readAll(db, CONTENT_STATE_STORE)).filter((item) => item.kind === "uncertain-question");
}

export async function toggleUncertainQuestion(questionId) {
  const db = await openPracticeDb();
  const id = `uncertain:${questionId}`;
  const existing = await readOne(db, CONTENT_STATE_STORE, id);
  if (existing) { await deleteOne(db, CONTENT_STATE_STORE, id); return false; }
  await put(db, CONTENT_STATE_STORE, { id, kind: "uncertain-question", targetId: questionId, updatedAt: new Date().toISOString() });
  return true;
}

export async function getBookmarks() {
  const db = await openPracticeDb();
  return readAll(db, BOOKMARKS_STORE);
}

export async function toggleBookmark(questionId) {
  const db = await openPracticeDb();
  const existing = await readOne(db, BOOKMARKS_STORE, questionId);
  if (existing) {
    await deleteOne(db, BOOKMARKS_STORE, questionId);
    return { questionId, bookmarked: false };
  }
  await put(db, BOOKMARKS_STORE, { questionId, createdAt: new Date().toISOString() });
  return { questionId, bookmarked: true };
}

export async function exportProgress() {
  const db = await openPracticeDb();
  const names = [ATTEMPTS_STORE, BOOKMARKS_STORE, META_STORE, CONTENT_STATE_STORE, LEARNING_EVENTS_STORE];
  const snapshot = await new Promise((resolve, reject) => {
    const tx = db.transaction(names, "readonly");
    const requests = Object.fromEntries(names.map((name) => [name, tx.objectStore(name).getAll()]));
    tx.oncomplete = () => resolve(Object.fromEntries(names.map((name) => [name, requests[name].result])));
    tx.onabort = () => reject(tx.error || new Error("备份读取失败"));
    tx.onerror = () => reject(tx.error || new Error("备份读取失败"));
  });
  return {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    attempts: snapshot[ATTEMPTS_STORE],
    bookmarks: snapshot[BOOKMARKS_STORE],
    meta: snapshot[META_STORE],
    contentState: snapshot[CONTENT_STATE_STORE],
    learningEvents: snapshot[LEARNING_EVENTS_STORE],
  };
}

export async function importProgress(payload) {
  if (!payload || ![1, 2].includes(payload.schemaVersion) || !Array.isArray(payload.attempts) || (payload.bookmarks !== undefined && !Array.isArray(payload.bookmarks))) {
    throw new Error("导入文件格式不正确");
  }
  if (payload.schemaVersion === 2 && ![payload.bookmarks, payload.meta, payload.contentState, payload.learningEvents].every(Array.isArray)) {
    throw new Error("完整备份缺少学习记录");
  }
  for (const item of payload.attempts) if (!item || !item.questionId || !item.answeredAt) throw new Error("作答记录不完整");
  for (const item of payload.bookmarks || []) if (!item || !item.questionId) throw new Error("收藏题记录不完整");
  if (payload.schemaVersion === 2) {
    for (const item of payload.meta) if (!item || !item.key) throw new Error("设置记录不完整");
    for (const item of payload.contentState) if (!item || !item.id) throw new Error("学习记录不完整");
    for (const item of payload.learningEvents) if (!item || !item.type || !item.occurredAt) throw new Error("学习事件不完整");
  }
  const db = await openPracticeDb();
  const names = payload.schemaVersion === 2
    ? [ATTEMPTS_STORE, BOOKMARKS_STORE, META_STORE, CONTENT_STATE_STORE, LEARNING_EVENTS_STORE]
    : [ATTEMPTS_STORE, BOOKMARKS_STORE, META_STORE];
  await new Promise((resolve, reject) => {
    const tx = db.transaction(names, "readwrite");
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error("导入事务已取消"));
    tx.onerror = () => reject(tx.error || new Error("导入失败"));
    for (const name of names) if (payload.schemaVersion === 2 || name !== META_STORE) tx.objectStore(name).clear();
    if (payload.schemaVersion === 1) tx.objectStore(META_STORE).delete("practice-session");
    for (const record of payload.attempts) { const { id: ignored, ...value } = record; tx.objectStore(ATTEMPTS_STORE).add(value); }
    for (const record of payload.bookmarks || []) tx.objectStore(BOOKMARKS_STORE).put(record);
    if (payload.schemaVersion === 2) {
      for (const record of payload.meta) tx.objectStore(META_STORE).put(record);
      for (const record of payload.contentState) tx.objectStore(CONTENT_STATE_STORE).put(record);
      for (const record of payload.learningEvents) { const { id: ignored, ...value } = record; tx.objectStore(LEARNING_EVENTS_STORE).add(value); }
    }
  });
  return getAttempts();
}

function put(db, storeName, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(tx.error || new Error("本地保存已取消"));
    tx.onerror = () => reject(tx.error || new Error("本地保存失败"));
  });
}

function readAll(db, storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const request = tx.objectStore(storeName).getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(sortRecords(request.result));
  });
}

function readOne(db, storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const request = tx.objectStore(storeName).get(key);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result || null);
  });
}

function deleteOne(db, storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error("本地删除已取消"));
    tx.onerror = () => reject(tx.error || new Error("本地删除失败"));
  });
}

function clearStore(db, storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error("本地清空已取消"));
    tx.onerror = () => reject(tx.error || new Error("本地清空失败"));
  });
}

function sortRecords(records) {
  return records.sort((a, b) => String(b.answeredAt || b.createdAt).localeCompare(String(a.answeredAt || a.createdAt)));
}
