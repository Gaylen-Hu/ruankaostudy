// 架构师研习所 API 服务：登录注册 + 学习记录同步；生产环境同时托管前端静态文件
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { config } from "./config.js";
import { initDatabase, query } from "./db.js";
import { verifyToken } from "./auth.js";
import { HttpError, examHistory, login, me, register, sync } from "./services.js";

const MAX_BODY = 8 * 1024 * 1024;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".md": "text/markdown; charset=utf-8", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".ogg": "audio/ogg" };

const send = (res, status, data) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new HttpError(413, "请求体过大")); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { reject(new HttpError(400, "JSON 格式错误")); }
    });
    req.on("error", reject);
  });
}

// 登录/注册的简单限流：每个 IP 10 分钟内最多 30 次
const attemptsByIp = new Map();
function rateLimit(ip) {
  const now = Date.now();
  const row = attemptsByIp.get(ip) || { count: 0, resetAt: now + 600000 };
  if (now > row.resetAt) { row.count = 0; row.resetAt = now + 600000; }
  row.count += 1;
  attemptsByIp.set(ip, row);
  if (row.count > 30) throw new HttpError(429, "尝试次数过多，请 10 分钟后再试");
}

function requireUser(req) {
  const auth = req.headers.authorization || "";
  const session = verifyToken(auth.startsWith("Bearer ") ? auth.slice(7) : "");
  if (!session) throw new HttpError(401, "登录已过期，请重新登录");
  return session;
}

const routes = {
  "GET /api/health": async () => { await query("SELECT 1"); return { ok: true, time: new Date().toISOString() }; },
  "POST /api/auth/register": async (req) => { rateLimit(req.socket.remoteAddress); return register(await readBody(req)); },
  "POST /api/auth/login": async (req) => { rateLimit(req.socket.remoteAddress); return login(await readBody(req)); },
  "GET /api/auth/me": async (req) => me(requireUser(req).userId),
  "POST /api/sync": async (req) => sync(requireUser(req).userId, await readBody(req)),
  "GET /api/exams": async (req) => examHistory(requireUser(req).userId),
};

function serveStatic(req, res) {
  const url = new URL(req.url, "http://localhost");
  let path = normalize(join(config.staticDir, decodeURIComponent(url.pathname)));
  if (!path.startsWith(config.staticDir)) { res.writeHead(403); res.end(); return; }
  if (!existsSync(path) || statSync(path).isDirectory()) {
    const indexInDir = join(path, "index.html");
    path = existsSync(indexInDir) ? indexInDir : join(config.staticDir, "index.html");
  }
  if (!existsSync(path)) { res.writeHead(404); res.end("请先执行 npm run build"); return; }
  const stat = statSync(path);
  const type = MIME[extname(path)] || "application/octet-stream";
  const headers = { "Content-Type": type, "Accept-Ranges": "bytes" };
  if (url.pathname.startsWith("/assets/")) headers["Cache-Control"] = "public, max-age=31536000, immutable";
  else if (url.pathname.startsWith("/data/") || url.pathname.startsWith("/practice/data/") || url.pathname.startsWith("/audio/")) headers["Cache-Control"] = "public, max-age=3600";
  const range = req.headers.range;
  if (range && type.startsWith("audio/")) {
    const match = range.match(/bytes=(\d*)-(\d*)/);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
      res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Content-Length": end - start + 1 });
      createReadStream(path, { start, end }).pipe(res);
      return;
    }
  }
  headers["Content-Length"] = stat.size;
  res.writeHead(200, headers);
  createReadStream(path).pipe(res);
}

const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;
  const handler = routes[`${req.method} ${pathname}`];
  if (handler) {
    try { send(res, 200, await handler(req)); }
    catch (error) {
      const status = error.status || 500;
      if (status >= 500) console.error(`[api] ${req.method} ${pathname}`, error);
      send(res, status, { error: status >= 500 ? "服务器开小差了，请稍后再试" : error.message });
    }
    return;
  }
  if (pathname.startsWith("/api/")) return send(res, 404, { error: "接口不存在" });
  if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res);
  res.writeHead(405); res.end();
});

try {
  await initDatabase();
  console.log(`[db] 已连接 ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}，表结构已就绪`);
} catch (error) {
  console.error(`[db] 数据库初始化失败：${error.message}\n请检查 .env 中的 DB_HOST / DB_PORT / DB_USER / DB_PASSWORD`);
  process.exit(1);
}

server.listen(config.port, () => console.log(`[server] http://localhost:${config.port}  （API: /api/*）`));
