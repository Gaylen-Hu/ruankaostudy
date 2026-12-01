// 读取配置：优先环境变量，其次项目根目录的 .env（KEY=VALUE 格式）
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");

function loadDotEnv() {
  const file = join(rootDir, ".env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match || line.trim().startsWith("#")) continue;
    const value = match[2].replace(/^["']|["']$/g, "");
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}
loadDotEnv();

export const config = {
  port: Number(process.env.PORT || 8787),
  db: {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "ruankao",
  },
  jwtSecret: process.env.JWT_SECRET || "dev-only-secret-change-me",
  tokenDays: Number(process.env.TOKEN_DAYS || 30),
  staticDir: join(rootDir, "dist", "client"),
  isProduction: process.env.NODE_ENV === "production",
};

if (config.isProduction && config.jwtSecret === "dev-only-secret-change-me") {
  console.error("[config] 生产环境必须设置 JWT_SECRET");
  process.exit(1);
}
