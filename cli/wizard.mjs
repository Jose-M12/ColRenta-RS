#!/usr/bin/env node
/**
 * ColRenta-RS — Interactive terminal wizard for Formulario 210.
 */
import { readFileSync } from "node:fs";
import { input, select, confirm, checkbox, number } from "@inquirer/prompts";
import { calculateDeclaration } from "../lib/calculate-service.mjs";
import {
  getConfig,
  setConfig,
  saveSession,
  listSessions,
  getSession,
  listAuditLog,
} from "../lib/db.mjs";
import { exportAll } from "../lib/export.mjs";

const instructivo = JSON.parse(
  readFileSync(new URL("../data/instructivo.json", import.meta.url), "utf8"),
);

const COP = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

function banner() {
  console.log("\n╔══════════════════════════════════════════════════════════╗");
  console.log("║  ColRenta-RS v1.0 — Declaración local y privada         ║");
  console.log("║  Formulario 210 • Año gravable 2025 / Presentación 2026 ║");
  console.log("╚══════════════════════════════════════════════════════════╝\n");
}

function helpPanel(key) {
  const section = instructivo[key];
  if (!section) return;
  console.log("\n┌─ Instructivo DIAN ─────────────────────────────────────");
  console.log(`│ ${section.title}`);
  console.log(`│`);
  const lines = section.text.match(/.{1,55}/g) ?? [section.text];
  for (const line of lines) console.log(`│ ${line}`);
  console.log("└────────────────────────────────────────────────────────\n");
}

async function launchMenu() {
  return select({
    message: "¿Qué desea hacer?",
    choices: [
      { name: "1) Nueva declaración (asistente paso a paso)", value: "wizard" },
      { name: "2) Cargar sesión guardada", value: "load" },
      { name: "3) Ejecutar con datos de demostración", value: "demo" },
      { name: "4) Configuración (año gravable, motor)", value: "config" },
      { name: "5) Ver registro de auditoría", value: "audit" },
      { name: "6) Importar OCR/LLM (próximamente)", value: "ocr", disabled: true },
      { name: "7) Salir", value: "exit" },
    ],
  });
}

async function configMenu() {
  const cfg = await getConfig();
  helpPanel("launch");
  console.log(`  Año gravable actual: ${cfg.taxYear}`);
  console.log(`  Motor:              ${cfg.engineMode}`);
  console.log(`  UVT:                $${cfg.uvt.toLocaleString("es-CO")}\n`);

  const taxYear = await select({
    message: "Año gravable:",
    choices: [
      { name: "2024", value: 2024 },
      { name: "2025 (recomendado)", value: 2025 },
      { name: "2026", value: 2026 },
    ],
    default: cfg.taxYear,
  });

  const engineMode = await select({
    message: "Modo del motor:",
    choices: [
      { name: "Node.js (colombia-tax-engine)", value: "node" },
      { name: "Rust (próximamente)", value: "rust", disabled: true },
    ],
    default: cfg.engineMode,
  });

  const uvtMap = { 2024: 47065, 2025: 52374, 2026: 55138 };
  await setConfig({ taxYear, engineMode, uvt: uvtMap[taxYear] });
  console.log("\n✓ Configuración guardada.\n");
}

async function showAuditLog() {
  const entries = await listAuditLog(15);
  console.log("\n── Registro de auditoría (últimas 15 entradas) ──\n");
  if (entries.length === 0) {
    console.log("  (vacío)\n");
    return;
  }
  for (const e of entries) {
    console.log(`  [${e.createdAt}] ${e.action}${e.sessionId ? ` (${e.sessionId.slice(0, 8)}…)` : ""}`);
    if (e.details.impuestoNeto != null) {
      console.log(`    Impuesto neto: ${COP.format(e.details.impuestoNeto)}`);
    }
  }
  console.log();
}

async function loadSessionMenu() {
  const sessions = await listSessions();
  if (sessions.length === 0) {
    console.log("\n  No hay sesiones guardadas. Cree una declaración primero.\n");
    return null;
  }
  const choice = await select({
    message: "Seleccione una sesión:",
    choices: sessions.map((s) => ({
      name: `${s.name} (CC ${s.cc}) — ${s.year} — ${s.updatedAt.slice(0, 10)}`,
      value: s.id,
    })),
  });
  const session = await getSession(choice);
  return session;
}

async function collectProfile(config) {
  helpPanel("profile");
  const profiles = await checkbox({
    message: "Seleccione su perfil (puede elegir varios):",
    choices: [
      { name: "Empleado (salario)", value: "empleado" },
      { name: "Independiente (honorarios)", value: "independiente" },
      { name: "Pensionado", value: "pensionado" },
      { name: "Mixto (varios tipos de ingreso)", value: "mixto" },
    ],
    required: true,
  });

  const flags = await checkbox({
    message: "Situaciones adicionales:",
    choices: [
      { name: "Tiene dependientes", value: "dependientes" },
      { name: "Patrimonio > umbral (72.000 UVT)", value: "patrimonio" },
      { name: "Ingresos del exterior", value: "exterior" },
      { name: "Ganancia ocasional", value: "ganancia" },
    ],
  });

  const cc = await input({
    message: "Número de cédula (sin puntos ni espacios):",
    validate: (v) => /^\d{6,12}$/.test(v) || "Ingrese una cédula válida (6-12 dígitos)",
  });

  const name = await input({
    message: "Nombre completo del declarante:",
    default: "Declarante",
  });

  return { profiles, flags, cc, name, year: config.taxYear };
}

async function collectTrabajo() {
  helpPanel("cedula");
  const casilla32 = await number({
    message: "Casilla 32 — Ingresos brutos por salarios ($):",
    min: 0,
    default: 0,
  });
  if (casilla32 === 0) return null;

  const salud = await number({
    message: "Aportes obligatorios a salud ($):",
    min: 0,
    default: Math.round(casilla32 * 0.04),
  });
  const pension = await number({
    message: "Aportes obligatorios a pensión ($):",
    min: 0,
    default: Math.round(casilla32 * 0.04),
  });
  const retencion = await number({
    message: "Retención en la fuente practicada ($):",
    min: 0,
    default: 0,
  });

  return { casilla32, casilla33_salud: salud, casilla33_pension: pension, retencion };
}

async function collectHonorarios() {
  helpPanel("honorarios");
  const casilla36 = await number({
    message: "Casilla 36 — Ingresos por honorarios ($):",
    min: 0,
    default: 0,
  });
  if (casilla36 === 0) return null;

  const costos = await number({
    message: "Costos y gastos deducibles ($):",
    min: 0,
    default: 0,
  });
  const retencion = await number({
    message: "Retención en la fuente ($):",
    min: 0,
    default: 0,
  });

  return { casilla36, costos, salud: 0, pension: 0, retencion, hasMoreThanOneEmployee: false };
}

async function collectCapital() {
  const casilla38 = await number({
    message: "Casilla 38 — Renta de capital / arrendamientos ($):",
    min: 0,
    default: 0,
  });
  if (casilla38 === 0) return null;
  const costos = await number({ message: "Costos ($):", min: 0, default: 0 });
  const retencion = await number({ message: "Retención ($):", min: 0, default: 0 });
  return { casilla38, costos, retencion };
}

async function collectDividendos() {
  const casilla40 = await number({
    message: "Casilla 40 — Dividendos ($):",
    min: 0,
    default: 0,
  });
  if (casilla40 === 0) return null;
  return { casilla40 };
}

async function collectPensiones() {
  helpPanel("pensiones");
  const casilla42 = await number({
    message: "Total mesadas pensionales del año ($):",
    min: 0,
    default: 0,
  });
  if (casilla42 === 0) return null;
  return { casilla42, mesadas: 13 };
}

async function collectPatrimonio(hasPatrimonio) {
  if (!hasPatrimonio) {
    const skip = await confirm({
      message: "¿Desea declarar patrimonio de todas formas?",
      default: false,
    });
    if (!skip) return { inmuebles: 0, cuentas: 0, vehiculos: 0, deudas: 0 };
  }

  helpPanel("patrimonio");
  const inmuebles = await number({ message: "Valor inmuebles ($):", min: 0, default: 0 });
  const cuentas = await number({ message: "Cuentas bancarias ($):", min: 0, default: 0 });
  const vehiculos = await number({ message: "Vehículos ($):", min: 0, default: 0 });
  const deudas = await number({ message: "Deudas vigentes ($):", min: 0, default: 0 });

  return { inmuebles, cuentas, vehiculos, deudas };
}

async function collectDeducciones(hasDependientes) {
  helpPanel("deducciones");
  const dependientes = hasDependientes
    ? await number({ message: "Número de dependientes (máx. 4):", min: 0, max: 4, default: 0 })
    : 0;

  const salud_prepagada = await number({
    message: "Medicina prepagada anual ($):",
    min: 0,
    default: 0,
  });
  const intereses_vivienda = await number({
    message: "Intereses crédito hipotecario ($):",
    min: 0,
    default: 0,
  });
  const afc = await number({ message: "Aportes AFC ($):", min: 0, default: 0 });
  const compras_factura_1pct = await number({
    message: "Compras con factura electrónica — base 1% ($):",
    min: 0,
    default: 0,
  });
  const gmf = await number({ message: "GMF pagado ($):", min: 0, default: 0 });
  const donacion_alimentos = await number({
    message: "Donaciones alimentos ($):",
    min: 0,
    default: 0,
  });

  return {
    dependientes,
    salud_prepagada,
    intereses_vivienda,
    afc,
    compras_factura_1pct,
    gmf,
    donacion_alimentos,
  };
}

function buildCanonical(profile, cedulas, patrimonio, special) {
  return {
    ingestion: { method: "manual", timestamp: new Date().toISOString(), confidence: 1.0 },
    metadata: {
      cc: profile.cc,
      name: profile.name,
      year: profile.year ?? 2025,
      isResident: true,
      profiles: profile.profiles,
    },
    flags: {
      tieneDependientes: profile.flags.includes("dependientes"),
      patrimonioMayorUmbral: profile.flags.includes("patrimonio"),
      ingresosExterior: profile.flags.includes("exterior"),
      gananciaOcasional: profile.flags.includes("ganancia"),
    },
    cedulas,
    patrimonio,
    special,
    issues: [],
  };
}

function printResults(form, formatted) {
  helpPanel("review");
  console.log("══════════════════════ RESUMEN DE DECLARACIÓN ══════════════════════\n");
  console.log(`  Declarante:     ${form.metadata.name} (CC ${form.metadata.cc})`);
  console.log(`  Año gravable:   ${form.metadata.year}`);
  console.log(`  Método:         ${form.ingestion.method} (confianza ${form.ingestion.confidence})`);
  console.log();
  console.log("  ── Ingresos declarados ──");
  if (form.cedulas.trabajo)
    console.log(`  Salarios (32):  ${COP.format(form.cedulas.trabajo.casilla32)}`);
  if (form.cedulas.honorarios)
    console.log(`  Honorarios (36):${COP.format(form.cedulas.honorarios.casilla36)}`);
  if (form.cedulas.capital)
    console.log(`  Capital (38):   ${COP.format(form.cedulas.capital.casilla38)}`);
  if (form.cedulas.dividendos)
    console.log(`  Dividendos (40):${COP.format(form.cedulas.dividendos.casilla40)}`);
  if (form.cedulas.pensiones)
    console.log(`  Pensiones (42): ${COP.format(form.cedulas.pensiones.casilla42)}`);
  console.log();
  console.log("  ── Resultado del motor tributario ──");
  console.log(`  Obligado a declarar:  ${formatted.obligadoDeclarar ? "SÍ" : "NO"}`);
  if (formatted.cedulaGeneral) {
    console.log(`  Renta líquida cédula:  ${COP.format(formatted.cedulaGeneral.rentaLiquida)}`);
    console.log(`  Impuesto cédula:      ${COP.format(formatted.cedulaGeneral.impuesto)}`);
  }
  console.log(`  Impuesto neto renta:  ${COP.format(formatted.impuestoNeto)}`);
  console.log(`  Retenciones:          ${COP.format(formatted.retenciones)}`);
  if (formatted.saldoAPagar > 0) {
    console.log(`  ► Saldo a PAGAR:      ${COP.format(formatted.saldoAPagar)}`);
  } else {
    console.log(`  ► Saldo a FAVOR:      ${COP.format(formatted.saldoAFavor)}`);
  }
  if (formatted.fechaLimite) {
    console.log(`  Fecha límite:         ${formatted.fechaLimite}`);
  }
  console.log("\n══════════════════════════════════════════════════════════════════\n");
}

async function postCalculationActions(form, formatted) {
  const doSave = await confirm({
    message: "¿Guardar sesión en base de datos local?",
    default: true,
  });
  let sessionId = null;
  if (doSave) {
    const saved = await saveSession(form, formatted);
    sessionId = saved.id;
    console.log(`\n✓ Sesión guardada: ${sessionId}\n`);
  }

  const doExport = await confirm({
    message: "¿Exportar declaración (JSON + XML + PDF)?",
    default: true,
  });
  if (doExport) {
    const exports = await exportAll(form, formatted);
    console.log(`  JSON: ${exports.json.path}`);
    console.log(`  XML:  ${exports.xml.path}`);
    console.log(`  PDF:  ${exports.pdf.path}\n`);
  }
}

async function runWizard() {
  const config = await getConfig();
  const profile = await collectProfile(config);
  const cedulas = {};

  const isEmpleado = profile.profiles.includes("empleado") || profile.profiles.includes("mixto");
  const isIndependiente =
    profile.profiles.includes("independiente") || profile.profiles.includes("mixto");
  const isPensionado = profile.profiles.includes("pensionado");

  if (isEmpleado) {
    const trabajo = await collectTrabajo();
    if (trabajo) cedulas.trabajo = trabajo;
  }
  if (isIndependiente) {
    const honorarios = await collectHonorarios();
    if (honorarios) cedulas.honorarios = honorarios;
  }
  if (isPensionado) {
    const pensiones = await collectPensiones();
    if (pensiones) cedulas.pensiones = pensiones;
  }

  const addCapital = await confirm({
    message: "¿Tiene ingresos por arrendamientos / renta de capital?",
    default: false,
  });
  if (addCapital) {
    const capital = await collectCapital();
    if (capital) cedulas.capital = capital;
  }

  const addDividendos = await confirm({
    message: "¿Recibió dividendos?",
    default: false,
  });
  if (addDividendos) {
    const dividendos = await collectDividendos();
    if (dividendos) cedulas.dividendos = dividendos;
  }

  const patrimonio = await collectPatrimonio(profile.flags.includes("patrimonio"));
  const special = await collectDeducciones(profile.flags.includes("dependientes"));
  const form = buildCanonical(profile, cedulas, patrimonio, special);

  const ok = await confirm({
    message: "¿Los datos son correctos? ¿Desea calcular la declaración?",
    default: true,
  });
  if (!ok) {
    console.log("\nDeclaración cancelada.\n");
    return;
  }

  const { canonical, result } = await calculateDeclaration(form, { source: "cli" });
  printResults(canonical, result);
  await postCalculationActions(canonical, result);
}

async function runDemo() {
  const dummy = JSON.parse(
    readFileSync(new URL("../data/dummy.json", import.meta.url), "utf8"),
  );
  console.log("\n📋 Ejecutando con datos de demostración (Carlos Rodríguez)...\n");
  const { canonical, result } = await calculateDeclaration(dummy, { source: "demo" });
  printResults(canonical, result);

  const saved = await saveSession(canonical, result);
  console.log(`✓ Sesión demo guardada: ${saved.id}`);

  const exports = await exportAll(canonical, result);
  console.log(`✓ Export JSON: ${exports.json.path}`);
  console.log(`✓ Export XML:  ${exports.xml.path}`);
  console.log(`✓ Export PDF:  ${exports.pdf.path}\n`);
}

async function runLoadSession() {
  const session = await loadSessionMenu();
  if (!session) return;

  if (session.result) {
    printResults(session.canonical, session.result);
    const recalc = await confirm({
      message: "¿Recalcular con el motor actual?",
      default: false,
    });
    if (!recalc) {
      await postCalculationActions(session.canonical, session.result);
      return;
    }
  }

  const { canonical, result } = await calculateDeclaration(session.canonical, {
    source: "cli-load",
    sessionId: session.id,
  });
  printResults(canonical, result);
  await postCalculationActions(canonical, result);
}

async function main() {
  banner();
  helpPanel("launch");

  if (process.argv.includes("--demo")) {
    await runDemo();
    return;
  }

  const choice = await launchMenu();

  switch (choice) {
    case "wizard":
      await runWizard();
      break;
    case "load":
      await runLoadSession();
      break;
    case "demo":
      await runDemo();
      break;
    case "config":
      await configMenu();
      break;
    case "audit":
      await showAuditLog();
      break;
    case "exit":
      console.log("\nHasta pronto.\n");
      break;
  }
}

main().catch((err) => {
  if (err.name === "ExitPromptError") {
    console.log("\n\nSesión cancelada.\n");
    process.exit(0);
  }
  console.error(err);
  process.exit(1);
});