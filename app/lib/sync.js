// 账号与离线优先同步：所有读写先落本地 IndexedDB，联网且已登录时再与服务器双向增量同步。
import { TOMBSTONE_KEY, deleteQuietly, getAll, getRecord, putMany, putRecord, stores } from "../study-db";

const AUTH_KEY = "ruankao-auth";
const SKIP_KEY = "ruankao-auth-skipped";
const STATE_KEY = "sync-state";
const BATCH = 1500;
const SYNCED_META = new Set(["study-profile"]);

// ---------- 登录态 ----------

export function getAuth() {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY) || "null"); } catch { return null; }
}
export function setAuth(auth) {
  if (auth) localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); else localStorage.removeItem(AUTH_KEY);
}
export const isAuthSkipped = () => localStorage.getItem(SKIP_KEY) === "1";
export const setAuthSkipped = (value) => (value ? localStorage.setItem(SKIP_KEY, "1") : localStorage.removeItem(SKIP_KEY));

export class ApiError extends Error {
  constructor(status, message, offline = false) { super(message); this.status = status; this.offline = offline; }
}

export async function api(path, { method = "GET", body, token = getAuth()?.token } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "网络不可用，记录已保存在本机，联网后自动同步", true);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error || `请求失败（${response.status}）`, response.status >= 502);
  return data;
}

export const loginRequest = (username, password) => api("/auth/login", { method: "POST", body: { username, password }, token: null });
export const registerRequest = (username, password, nickname) => api("/auth/register", { method: "POST", body: { username, password, nickname }, token: null });

// ---------- 本地 ↔ 同步格式 ----------

export const attemptUid = (attempt) => attempt.uid || `a:${attempt.questionId}:${attempt.answeredAt}`;
const recordTime = (value) => value?.updatedAt || value?.createdAt || "1970-01-01T00:00:00.000Z";

export async function getSyncState() {
  return (await getRecord(stores.meta, STATE_KEY))?.value || null;
}
async function saveSyncState(value) {
  await putRecord(stores.meta, { key: STATE_KEY, value });
}

/** 本机是否有任何学习数据。 */
export async function localDataSize() {
  const [attempts, content, bookmarks] = await Promise.all([getAll(stores.attempts), getAll(stores.contentState), getAll(stores.questionBookmarks)]);
  return attempts.length + content.length + bookmarks.length;
}

/** 登录成功后：决定本机数据归属。返回 "same" | "adopt" | "conflict"。 */
export async function checkOwnership(userId) {
  const state = await getSyncState();
  if (state?.userId === userId) return "same";
  if (!state?.userId) return "adopt";
  return (await localDataSize()) > 0 ? "conflict" : "adopt";
}

export async function bindUser(userId) {
  await saveSyncState({ userId, attemptCursor: 0, recordCursor: null, lastRecordPushAt: "1970-01-01T00:00:00.000Z", lastSyncAt: null });
}

async function collectDirtyRecords(since) {
  const [content, bookmarks, profile, tombstones] = await Promise.all([
    getAll(stores.contentState), getAll(stores.questionBookmarks), getRecord(stores.meta, "study-profile"), getRecord(stores.meta, TOMBSTONE_KEY),
  ]);
  const records = [];
  for (const item of content) if (recordTime(item) > since) records.push({ key: `cs:${item.id}`, kind: item.kind || "unknown", targetId: item.targetId ?? null, payload: item, updatedAt: recordTime(item) });
  for (const item of bookmarks) if (recordTime(item) > since) records.push({ key: `bm:${item.questionId}`, kind: "question-bookmark", targetId: item.questionId, payload: item, updatedAt: recordTime(item) });
  if (profile && recordTime(profile) > since) records.push({ key: "meta:study-profile", kind: "study-profile", targetId: null, payload: profile, updatedAt: recordTime(profile) });
  for (const item of tombstones?.value || []) records.push({ key: item.key, kind: item.kind, targetId: item.targetId, deleted: true, updatedAt: item.deletedAt });
  return { records, tombstoneCount: (tombstones?.value || []).length };
}

async function applyRemoteRecords(records) {
  let applied = 0;
  for (const record of records) {
    const [prefix, ...rest] = record.key.split(":");
    const id = rest.join(":");
    const store = prefix === "cs" ? stores.contentState : prefix === "bm" ? stores.questionBookmarks : prefix === "meta" && SYNCED_META.has(id) ? stores.meta : null;
    if (!store) continue;
    const local = await getRecord(store, id);
    if (local && recordTime(local) > record.updatedAt) continue; // 本地更新，保留本地（后写者胜）
    if (record.deleted) { if (local) { await deleteQuietly(store, id); applied += 1; } continue; }
    if (local && recordTime(local) === record.updatedAt) continue; // 已一致
    if (record.payload) { await putRecord(store, record.payload); applied += 1; }
  }
  return applied;
}

let running = null;

/**
 * 执行一次完整同步（推送本地新数据 → 拉取服务器新数据）。并发调用会复用同一次同步。
 * 返回 { pushed, pulled }。
 */
export function syncNow() {
  if (!running) running = doSync().finally(() => { running = null; });
  return running;
}

async function doSync() {
  const auth = getAuth();
  if (!auth?.token) throw new ApiError(401, "未登录");
  let state = await getSyncState();
  if (!state || state.userId !== auth.user.id) throw new ApiError(409, "本机数据尚未绑定当前账号");
  let pushed = 0, pulled = 0;

  // 1. 推送未同步的作答
  const attempts = await getAll(stores.attempts);
  const unsynced = attempts.filter((item) => !item.synced);
  const localUids = new Set(attempts.map(attemptUid));
  const pushStartedAt = new Date().toISOString();
  const { records: dirty } = await collectDirtyRecords(state.lastRecordPushAt);

  // 分批推送（作答 + 记录），每次请求同时拉回服务器的新数据，直到双方都没有更多
  const chunk = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
  const attemptChunks = chunk(unsynced, BATCH);
  const recordChunks = chunk(dirty, 1000);
  const rounds = Math.max(attemptChunks.length, recordChunks.length, 1);
  let hasMore = false;
  for (let i = 0; (i < rounds || hasMore) && i < 500; i += 1) {
    const batch = attemptChunks[i] || [];
    const recordBatch = recordChunks[i] || [];
    const result = await api("/sync", { method: "POST", body: { attempts: batch.map((item) => ({ ...item, uid: attemptUid(item) })), records: recordBatch, cursor: { attempt: state.attemptCursor, record: state.recordCursor } } });
    if (batch.length) await putMany(stores.attempts, batch.map((item) => ({ ...item, uid: attemptUid(item), synced: true })));
    pushed += batch.length + recordBatch.length;
    pulled += await applyPull(result, localUids);
    state = { ...state, attemptCursor: result.cursor.attempt, recordCursor: result.cursor.record };
    await saveSyncState(state);
    hasMore = Boolean(result.hasMore);
  }

  // 3. 推送成功：清理墓碑，记录推送时间
  const tombstones = (await getRecord(stores.meta, TOMBSTONE_KEY))?.value || [];
  await putRecord(stores.meta, { key: TOMBSTONE_KEY, value: tombstones.filter((item) => item.deletedAt > pushStartedAt) });
  state = { ...state, lastRecordPushAt: pushStartedAt, lastSyncAt: new Date().toISOString() };
  await saveSyncState(state);
  return { pushed, pulled, lastSyncAt: state.lastSyncAt };
}

async function applyPull(result, localUids) {
  const fresh = result.attempts.filter((item) => !localUids.has(item.uid)).map((item) => ({ ...item, synced: true }));
  fresh.forEach((item) => localUids.add(item.uid));
  await putMany(stores.attempts, fresh, "add");
  return fresh.length + await applyRemoteRecords(result.records);
}
