import { query, withTransaction } from "./db.js";
import { hashPassword, issueToken, verifyPassword } from "./auth.js";

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const USERNAME_RE = /^[A-Za-z0-9_\u4e00-\u9fa5]{3,32}$/;
const toDate = (value) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? new Date() : date; };
const iso = (value) => (value instanceof Date ? value.toISOString() : value ? new Date(value).toISOString() : null);
const str = (value, max) => (value === null || value === undefined ? null : String(value).slice(0, max));
const publicUser = (row) => ({ id: Number(row.id), username: row.username, nickname: row.nickname || row.username, createdAt: iso(row.created_at) });

// ---------- 账号 ----------

export async function register({ username, password, nickname }) {
  username = String(username || "").trim();
  if (!USERNAME_RE.test(username)) throw new HttpError(400, "用户名需为 3–32 位字母、数字、下划线或中文");
  if (String(password || "").length < 6) throw new HttpError(400, "密码至少 6 位");
  const exists = await query("SELECT id FROM users WHERE username = ?", [username]);
  if (exists.length) throw new HttpError(409, "用户名已被注册");
  const hash = await hashPassword(String(password));
  const result = await query("INSERT INTO users (username, password_hash, nickname, last_login_at) VALUES (?, ?, ?, NOW(3))", [username, hash, str(nickname || username, 64)]);
  const [user] = await query("SELECT * FROM users WHERE id = ?", [result.insertId]);
  return { token: issueToken(user), user: publicUser(user) };
}

export async function login({ username, password }) {
  const [user] = await query("SELECT * FROM users WHERE username = ?", [String(username || "").trim()]);
  if (!user || !(await verifyPassword(String(password || ""), user.password_hash))) throw new HttpError(401, "用户名或密码错误");
  await query("UPDATE users SET last_login_at = NOW(3) WHERE id = ?", [user.id]);
  return { token: issueToken(user), user: publicUser(user) };
}

export async function me(userId) {
  const [user] = await query("SELECT * FROM users WHERE id = ?", [userId]);
  if (!user) throw new HttpError(401, "账号不存在，请重新登录");
  const [counts] = await query("SELECT (SELECT COUNT(*) FROM attempts WHERE user_id = ?) AS attempts, (SELECT COUNT(*) FROM learning_records WHERE user_id = ? AND deleted = 0) AS records", [userId, userId]);
  return { user: publicUser(user), stats: { attempts: Number(counts.attempts), records: Number(counts.records) } };
}

// ---------- 同步 ----------

const MAX_PUSH = 2000;
const PULL_LIMIT = 3000;

/**
 * 双向增量同步。
 * 请求：{ attempts: [...], records: [...], cursor: { attempt: 服务端作答自增 id, record: ISO 时间 } }
 * 响应：服务端在 cursor 之后的新数据 + 新 cursor。客户端按 uid / key 去重，记录按 updatedAt 后写者胜。
 */
export async function sync(userId, body = {}) {
  const attempts = Array.isArray(body.attempts) ? body.attempts : [];
  const records = Array.isArray(body.records) ? body.records : [];
  if (attempts.length > MAX_PUSH || records.length > MAX_PUSH) throw new HttpError(413, `单次最多同步 ${MAX_PUSH} 条，请分批`);

  await withTransaction(async (db) => {
    if (attempts.length) {
      const rows = attempts.filter((a) => a && a.uid && a.questionId && a.answeredAt).map((a) => [
        userId, str(a.uid, 80), str(a.questionId, 128), a.chapterId ? Number(a.chapterId) : null, str(a.topicId, 64), str(a.sourceType, 8), str(a.term, 64),
        str(a.answer || "", 8), str(a.correctAnswer || "", 8), a.correct ? 1 : 0, str(a.mode, 16), Math.max(0, Math.min(4e9, Number(a.durationMs) || 0)),
        toDate(a.answeredAt), JSON.stringify({ module: a.module || null, knowledge: a.knowledge || null }),
      ]);
      if (rows.length) await db.query(`INSERT IGNORE INTO attempts (user_id, uid, question_id, chapter_id, topic_id, source_type, term, answer, correct_answer, correct, mode, duration_ms, answered_at, extra) VALUES ?`, [rows]);
    }
    for (const r of records) {
      if (!r || !r.key || !r.kind) continue;
      const payload = r.deleted ? null : JSON.stringify(r.payload ?? null);
      if (payload && payload.length > 256 * 1024) throw new HttpError(413, `记录 ${r.key} 过大`);
      const updatedAt = toDate(r.updatedAt);
      await db.query(`INSERT INTO learning_records (user_id, record_key, kind, target_id, payload, deleted, client_updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          kind = IF(VALUES(client_updated_at) >= client_updated_at, VALUES(kind), kind),
          target_id = IF(VALUES(client_updated_at) >= client_updated_at, VALUES(target_id), target_id),
          payload = IF(VALUES(client_updated_at) >= client_updated_at, VALUES(payload), payload),
          deleted = IF(VALUES(client_updated_at) >= client_updated_at, VALUES(deleted), deleted),
          client_updated_at = GREATEST(client_updated_at, VALUES(client_updated_at))`,
      [userId, str(r.key, 191), str(r.kind, 40), str(r.targetId, 191), payload, r.deleted ? 1 : 0, updatedAt]);
      if (r.kind === "exam-result" && !r.deleted && r.payload) {
        const p = r.payload;
        await db.query(`INSERT IGNORE INTO exam_results (user_id, record_key, title, term, score, correct, total, duration_sec, taken_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [userId, str(r.key, 191), str(p.title || "", 128), str(p.term || "", 64), Number(p.score) || 0, Number(p.correct) || 0, Number(p.total) || 0, Number(p.durationSec) || 0, updatedAt]);
      }
    }
  });

  const attemptCursor = Math.max(0, Number(body.cursor?.attempt) || 0);
  const pulledAttempts = await query(`SELECT id, uid, question_id, chapter_id, topic_id, source_type, term, answer, correct_answer, correct, mode, duration_ms, answered_at, extra FROM attempts WHERE user_id = ? AND id > ? ORDER BY id LIMIT ?`, [userId, attemptCursor, PULL_LIMIT]);
  // 记录游标回退 2 秒，防止同一毫秒并发提交被漏掉；重复数据由客户端幂等处理
  const recordCursor = body.cursor?.record ? new Date(new Date(body.cursor.record).getTime() - 2000) : new Date(0);
  const pulledRecords = await query(`SELECT record_key, kind, target_id, payload, deleted, client_updated_at, server_updated_at FROM learning_records WHERE user_id = ? AND server_updated_at > ? ORDER BY server_updated_at LIMIT ?`, [userId, recordCursor, PULL_LIMIT]);

  const lastRecord = pulledRecords.at(-1);
  return {
    attempts: pulledAttempts.map((row) => {
      const extra = typeof row.extra === "string" ? JSON.parse(row.extra) : row.extra || {};
      return {
        uid: row.uid, questionId: row.question_id, chapterId: row.chapter_id, topicId: row.topic_id, sourceType: row.source_type, term: row.term,
        answer: row.answer, correctAnswer: row.correct_answer, correct: Boolean(row.correct), mode: row.mode, durationMs: row.duration_ms,
        answeredAt: iso(row.answered_at), module: extra.module || null, knowledge: extra.knowledge || "",
      };
    }),
    records: pulledRecords.map((row) => ({
      key: row.record_key, kind: row.kind, targetId: row.target_id, deleted: Boolean(row.deleted),
      payload: typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload, updatedAt: iso(row.client_updated_at),
    })),
    cursor: {
      attempt: pulledAttempts.length ? Number(pulledAttempts.at(-1).id) : attemptCursor,
      record: lastRecord ? iso(lastRecord.server_updated_at) : (body.cursor?.record || null),
    },
    hasMore: pulledAttempts.length === PULL_LIMIT || pulledRecords.length === PULL_LIMIT,
    serverTime: new Date().toISOString(),
  };
}

export async function examHistory(userId) {
  const rows = await query("SELECT title, term, score, correct, total, duration_sec, taken_at FROM exam_results WHERE user_id = ? ORDER BY taken_at", [userId]);
  return rows.map((row) => ({ ...row, taken_at: iso(row.taken_at) }));
}
