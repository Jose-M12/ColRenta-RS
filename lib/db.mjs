/**
 * SQLite persistence via sql.js — sessions, config, audit log.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import initSqlJs from "sql.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "data");
const DB_PATH = join(DATA_DIR, "colrenta.db");

let dbPromise = null;

async function getDb() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const SQL = await initSqlJs();
      if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });

      let db;
      if (existsSync(DB_PATH)) {
        db = new SQL.Database(readFileSync(DB_PATH));
      } else {
        db = new SQL.Database();
      }

      db.run(`
        CREATE TABLE IF NOT EXISTS config (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
          id TEXT PRIMARY KEY,
          cc TEXT NOT NULL,
          name TEXT NOT NULL,
          year INTEGER NOT NULL,
          canonical TEXT NOT NULL,
          result TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS audit_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          session_id TEXT,
          action TEXT NOT NULL,
          details TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
      `);
      persist(db);
      return db;
    })();
  }
  return dbPromise;
}

function persist(db) {
  writeFileSync(DB_PATH, Buffer.from(db.export()));
}

function queryAll(db, sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function queryOne(db, sql, params = []) {
  const rows = queryAll(db, sql, params);
  return rows[0] ?? null;
}

export async function getConfig() {
  const db = await getDb();
  const rows = queryAll(db, "SELECT key, value FROM config");
  const config = { taxYear: 2025, engineMode: "node", uvt: 52374 };
  for (const row of rows) {
    if (row.key === "taxYear") config.taxYear = Number(row.value);
    else if (row.key === "engineMode") config.engineMode = row.value;
    else if (row.key === "uvt") config.uvt = Number(row.value);
  }
  return config;
}

export async function setConfig(updates) {
  const db = await getDb();
  for (const [key, value] of Object.entries(updates)) {
    db.run("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)", [key, String(value)]);
  }
  persist(db);
  await appendAudit({ action: "config_update", details: { updates } });
  return getConfig();
}

export async function saveSession(canonical, result = null) {
  const db = await getDb();
  const id = canonical.metadata?.sessionId ?? randomUUID();
  const now = new Date().toISOString();
  canonical.metadata = { ...canonical.metadata, sessionId: id };

  const existing = queryOne(db, "SELECT id FROM sessions WHERE id = ?", [id]);
  if (existing) {
    db.run(
      "UPDATE sessions SET canonical = ?, result = ?, updated_at = ? WHERE id = ?",
      [JSON.stringify(canonical), result ? JSON.stringify(result) : null, now, id],
    );
  } else {
    db.run(
      `INSERT INTO sessions (id, cc, name, year, canonical, result, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        canonical.metadata.cc,
        canonical.metadata.name ?? "Declarante",
        canonical.metadata.year ?? 2025,
        JSON.stringify(canonical),
        result ? JSON.stringify(result) : null,
        now,
        now,
      ],
    );
  }
  persist(db);
  await appendAudit({
    sessionId: id,
    action: "session_save",
    details: { cc: canonical.metadata.cc, name: canonical.metadata.name },
  });
  return { id, canonical };
}

export async function listSessions() {
  const db = await getDb();
  return queryAll(
    db,
    "SELECT id, cc, name, year, created_at, updated_at FROM sessions ORDER BY updated_at DESC",
  ).map((row) => ({
    id: row.id,
    cc: row.cc,
    name: row.name,
    year: row.year,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function getSession(id) {
  const db = await getDb();
  const row = queryOne(
    db,
    "SELECT id, cc, name, year, canonical, result, created_at, updated_at FROM sessions WHERE id = ?",
    [id],
  );
  if (!row) return null;
  return {
    id: row.id,
    cc: row.cc,
    name: row.name,
    year: row.year,
    canonical: JSON.parse(row.canonical),
    result: row.result ? JSON.parse(row.result) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function deleteSession(id) {
  const db = await getDb();
  db.run("DELETE FROM sessions WHERE id = ?", [id]);
  persist(db);
  await appendAudit({ sessionId: id, action: "session_delete", details: {} });
}

export async function appendAudit({ sessionId = null, action, details }) {
  const db = await getDb();
  const now = new Date().toISOString();
  db.run(
    "INSERT INTO audit_log (session_id, action, details, created_at) VALUES (?, ?, ?, ?)",
    [sessionId, action, JSON.stringify(details), now],
  );
  persist(db);
}

export async function listAuditLog(limit = 50) {
  const db = await getDb();
  return queryAll(
    db,
    "SELECT id, session_id, action, details, created_at FROM audit_log ORDER BY id DESC LIMIT ?",
    [Number(limit)],
  ).map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    action: row.action,
    details: JSON.parse(row.details),
    createdAt: row.created_at,
  }));
}