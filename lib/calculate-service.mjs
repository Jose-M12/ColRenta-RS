/**
 * Unified calculation service — engine + audit log.
 */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalToTaxPayer, formatTaxResult } from "../engine/mapper.mjs";
import { appendAudit, getConfig } from "./db.mjs";

const require = createRequire(import.meta.url);
const { TaxEngine } = require("colombia-tax-engine");

const __dirname = dirname(fileURLToPath(import.meta.url));
const uvtTable = JSON.parse(
  readFileSync(join(__dirname, "..", "data", "uvt.json"), "utf8"),
);

/**
 * @param {object} canonical
 * @param {{ sessionId?: string, source?: string }} opts
 */
export async function calculateDeclaration(canonical, opts = {}) {
  const config = await getConfig();
  const form = { ...canonical };
  form.metadata = {
    ...form.metadata,
    year: form.metadata?.year ?? config.taxYear,
  };

  const taxpayer = canonicalToTaxPayer(form);
  const raw = TaxEngine.calculate(taxpayer);
  const result = formatTaxResult(raw);

  const auditEntry = {
    sessionId: opts.sessionId ?? form.metadata?.sessionId ?? null,
    action: "calculate",
    details: {
      source: opts.source ?? "unknown",
      cc: form.metadata.cc,
      year: form.metadata.year,
      engine: "colombia-tax-engine@1.2.0",
      engineMode: config.engineMode,
      uvt: uvtTable[String(form.metadata.year)] ?? config.uvt,
      impuestoNeto: result.impuestoNeto,
      saldoAPagar: result.saldoAPagar,
      saldoAFavor: result.saldoAFavor,
      obligadoDeclarar: result.obligadoDeclarar,
    },
  };
  await appendAudit(auditEntry);

  return { canonical: form, taxpayer, result, raw, config };
}