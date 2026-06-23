#!/usr/bin/env node
/**
 * Full integration test with dummy data — calculate, persist, export, audit.
 */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getConfig,
  setConfig,
  saveSession,
  listSessions,
  getSession,
  listAuditLog,
} from "../lib/db.mjs";
import { calculateDeclaration } from "../lib/calculate-service.mjs";
import { exportAll, buildCasillaMap } from "../lib/export.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.log(`  ✗ ${label}`);
    failed++;
  }
}

async function run() {
  console.log("\n═══════════════════════════════════════════════════");
  console.log(" ColRenta-RS — Full Integration Test (dummy data)");
  console.log("═══════════════════════════════════════════════════\n");

  const dummy = JSON.parse(readFileSync(join(ROOT, "data/dummy.json"), "utf8"));

  // 1. Config
  console.log("── Config ──");
  const cfg = await setConfig({ taxYear: 2025, engineMode: "node", uvt: 52374 });
  assert(cfg.taxYear === 2025, "Config taxYear = 2025");
  assert(cfg.engineMode === "node", "Config engineMode = node");
  const cfg2 = await getConfig();
  assert(cfg2.uvt === 52374, "Config UVT persisted");

  // 2. Calculate
  console.log("\n── Calculation ──");
  const calc = await calculateDeclaration(dummy, { source: "test" });
  assert(calc.result.obligadoDeclarar === true, "Obligado a declarar = true");
  assert(calc.result.impuestoNeto > 0, "Impuesto neto > 0");
  assert(calc.result.impuestoNeto === 53777746, `Impuesto neto = 53.777.746 (got ${calc.result.impuestoNeto})`);
  assert(calc.result.saldoAPagar === 34097746, `Saldo a pagar = 34.097.746 (got ${calc.result.saldoAPagar})`);
  assert(calc.result.retenciones === 19680000, `Retenciones = 19.680.000 (got ${calc.result.retenciones})`);
  assert(calc.result.fechaLimite === "2025-10-15", "Fecha límite = 2025-10-15");

  // 3. Casilla map
  console.log("\n── Casilla mapping ──");
  const casillas = buildCasillaMap(dummy);
  assert(casillas.casilla32 === 180000000, "Casilla 32 mapped");
  assert(casillas.casilla36 === 60000000, "Casilla 36 mapped");
  assert(casillas.casilla38 === 48000000, "Casilla 38 mapped");
  assert(casillas.casilla40 === 80000000, "Casilla 40 mapped");
  assert(casillas.patrimonio_inmuebles === 520000000, "Patrimonio inmuebles mapped");

  // 4. Save & load session
  console.log("\n── Persistence ──");
  const saved = await saveSession(calc.canonical, calc.result);
  assert(saved.id, "Session saved with ID");
  const sessions = await listSessions();
  assert(sessions.length >= 1, "Sessions list not empty");
  const loaded = await getSession(saved.id);
  assert(loaded?.canonical.metadata.cc === "1234567890", "Session loaded — CC matches");
  assert(loaded?.result.impuestoNeto === 53777746, "Session loaded — result matches");

  // 5. Export
  console.log("\n── Export ──");
  const exports = await exportAll(loaded.canonical, loaded.result);
  assert(existsSync(exports.json.path), "JSON export file exists");
  assert(existsSync(exports.xml.path), "XML export file exists");
  assert(existsSync(exports.pdf.path), "PDF export file exists");
  assert(exports.pdf.size > 500, "PDF has content");
  const xmlContent = readFileSync(exports.xml.path, "utf8");
  assert(xmlContent.includes("<Formulario210"), "XML has root element");
  assert(xmlContent.includes("<Casilla32>180000000</Casilla32>"), "XML has casilla 32");

  // 6. Audit log
  console.log("\n── Audit log ──");
  const audit = await listAuditLog(20);
  assert(audit.length >= 3, "Audit log has entries");
  const calcEntries = audit.filter((e) => e.action === "calculate");
  assert(calcEntries.length >= 1, "Audit has calculate entry");
  const saveEntries = audit.filter((e) => e.action === "session_save");
  assert(saveEntries.length >= 1, "Audit has session_save entry");

  // Summary
  console.log("\n═══════════════════════════════════════════════════");
  console.log(` Results: ${passed} passed, ${failed} failed`);
  console.log("═══════════════════════════════════════════════════\n");

  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("Test failed with error:", err);
  process.exit(1);
});