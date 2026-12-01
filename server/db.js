import { readFileSync } from "node:fs";
import { join } from "node:path";
import mysql from "mysql2/promise";
import { config, rootDir } from "./config.js";

let pool = null;

/** 自动建库建表（幂等）。 */
export async function initDatabase() {
  const { database, ...connection } = config.db;
  if (!/^[A-Za-z0-9_]+$/.test(database)) throw new Error(`非法数据库名：${database}`);
  const admin = await mysql.createConnection({ ...connection, multipleStatements: true });
  try {
    await admin.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await admin.query(`USE \`${database}\``);
    await admin.query(readFileSync(join(rootDir, "server", "schema.sql"), "utf8"));
  } finally {
    await admin.end();
  }
}

export function getPool() {
  if (!pool) {
    pool = mysql.createPool({ ...config.db, connectionLimit: 10, timezone: "Z", dateStrings: false, charset: "utf8mb4" });
  }
  return pool;
}

export async function query(sql, params = []) {
  const [rows] = await getPool().query(sql, params);
  return rows;
}

export async function withTransaction(fn) {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await fn(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
