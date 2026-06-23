#!/usr/bin/env node
/**
 * ColRenta-RS local web server — HTML wizard + REST API.
 */
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getConfig,
  setConfig,
  saveSession,
  listSessions,
  getSession,
  deleteSession,
  listAuditLog,
} from "./lib/db.mjs";
import { calculateDeclaration } from "./lib/calculate-service.mjs";
import { exportJson, exportXml, exportPdf } from "./lib/export.mjs";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.PORT ?? 3847);
const HOST = process.env.HOST ?? "127.0.0.1";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function readJson(relPath) {
  return JSON.parse(readFileSync(join(__dirname, relPath), "utf8"));
}

function send(res, status, body, contentType = "application/json") {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(typeof body === "string" ? body : JSON.stringify(body, null, 2));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

function serveStatic(req, res) {
  let path = req.url?.split("?")[0] ?? "/";
  path = path === "/" ? "/web/index.html" : path;
  if (!path.startsWith("/web/")) path = "/web" + path;
  const filePath = join(__dirname, path);
  if (!existsSync(filePath) || extname(filePath) === "") {
    send(res, 404, { error: "Not found" });
    return;
  }
  const ext = extname(filePath);
  send(res, 200, readFileSync(filePath), MIME[ext] ?? "application/octet-stream");
}

const server = createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    send(res, 204, "");
    return;
  }

  const url = new URL(req.url ?? "/", `http://${HOST}`);
  const path = url.pathname;

  try {
    if (path === "/api/instructivo") {
      send(res, 200, readJson("data/instructivo.json"));
      return;
    }

    if (path === "/api/demo") {
      send(res, 200, readJson("data/dummy.json"));
      return;
    }

    if (path === "/api/config") {
      if (req.method === "GET") {
        send(res, 200, await getConfig());
      } else if (req.method === "PUT" || req.method === "POST") {
        const body = await readBody(req);
        send(res, 200, await setConfig(body));
      }
      return;
    }

    if (path === "/api/sessions") {
      if (req.method === "GET") {
        send(res, 200, await listSessions());
      } else if (req.method === "POST") {
        const body = await readBody(req);
        const saved = await saveSession(body.canonical, body.result ?? null);
        send(res, 201, saved);
      }
      return;
    }

    if (path.startsWith("/api/sessions/")) {
      const id = path.split("/").pop();
      if (req.method === "GET") {
        const session = await getSession(id);
        if (!session) send(res, 404, { error: "Session not found" });
        else send(res, 200, session);
      } else if (req.method === "DELETE") {
        await deleteSession(id);
        send(res, 200, { deleted: id });
      }
      return;
    }

    if (path === "/api/audit") {
      const limit = Number(url.searchParams.get("limit") ?? 50);
      send(res, 200, await listAuditLog(limit));
      return;
    }

    if (path === "/api/calculate" && req.method === "POST") {
      const body = await readBody(req);
      const autoSave = body.autoSave;
      delete body.autoSave;
      const output = await calculateDeclaration(body, { source: "web" });
      if (autoSave) {
        const saved = await saveSession(output.canonical, output.result);
        output.sessionId = saved.id;
      }
      send(res, 200, output);
      return;
    }

    if (path.startsWith("/api/export/")) {
      const parts = path.split("/");
      const format = parts[3];
      const sessionId = parts[4];
      const session = sessionId ? await getSession(sessionId) : null;
      const canonical = session?.canonical ?? (await readBody(req).catch(() => null));
      const result = session?.result ?? null;

      if (!canonical) {
        send(res, 400, { error: "No session or canonical data" });
        return;
      }

      if (format === "json") {
        const exp = exportJson(canonical, result);
        send(res, 200, { path: exp.path, filename: exp.filename, content: exp.content });
      } else if (format === "xml") {
        const exp = exportXml(canonical, result);
        send(res, 200, { path: exp.path, filename: exp.filename, content: exp.content });
      } else if (format === "pdf") {
        const exp = await exportPdf(canonical, result);
        send(res, 200, { path: exp.path, filename: exp.filename, size: exp.size });
      } else {
        send(res, 400, { error: "Format must be json, xml, or pdf" });
      }
      return;
    }

    if (path.startsWith("/api/")) {
      send(res, 404, { error: "API endpoint not found" });
      return;
    }

    serveStatic(req, res);
  } catch (err) {
    send(res, 500, { error: err.message ?? "Internal server error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n╔══════════════════════════════════════════════════════════╗`);
  console.log(`║  ColRenta-RS Web — http://${HOST}:${PORT}                  ║`);
  console.log(`║  100% local • Sin envío de datos externos               ║`);
  console.log(`╚══════════════════════════════════════════════════════════╝\n`);
});