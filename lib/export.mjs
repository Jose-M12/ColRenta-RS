/**
 * Export declarations as JSON, XML (DIAN casillas), or PDF summary.
 */
import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXPORT_DIR = join(__dirname, "..", "data", "exports");

function ensureExportDir() {
  if (!existsSync(EXPORT_DIR)) mkdirSync(EXPORT_DIR, { recursive: true });
}

function cop(n) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(n ?? 0);
}

function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Build DIAN-oriented casilla map from canonical form. */
export function buildCasillaMap(canonical) {
  const { metadata, cedulas = {}, patrimonio = {}, special = {} } = canonical;
  const casillas = {
    identificacion: metadata.cc,
    nombre: metadata.name,
    anio_gravable: metadata.year,
    casilla32: cedulas.trabajo?.casilla32 ?? 0,
    casilla33_salud: cedulas.trabajo?.casilla33_salud ?? 0,
    casilla33_pension: cedulas.trabajo?.casilla33_pension ?? 0,
    casilla33_fsp: cedulas.trabajo?.casilla33_fsp ?? 0,
    retencion_trabajo: cedulas.trabajo?.retencion ?? 0,
    casilla36: cedulas.honorarios?.casilla36 ?? 0,
    costos_honorarios: cedulas.honorarios?.costos ?? 0,
    retencion_honorarios: cedulas.honorarios?.retencion ?? 0,
    casilla38: cedulas.capital?.casilla38 ?? 0,
    costos_capital: cedulas.capital?.costos ?? 0,
    retencion_capital: cedulas.capital?.retencion ?? 0,
    casilla40: cedulas.dividendos?.casilla40 ?? 0,
    casilla42: cedulas.pensiones?.casilla42 ?? 0,
    patrimonio_inmuebles: patrimonio.inmuebles ?? 0,
    patrimonio_cuentas: patrimonio.cuentas ?? 0,
    patrimonio_vehiculos: patrimonio.vehiculos ?? 0,
    patrimonio_deudas: patrimonio.deudas ?? 0,
    dependientes: special.dependientes ?? 0,
    salud_prepagada: special.salud_prepagada ?? 0,
    intereses_vivienda: special.intereses_vivienda ?? 0,
    afc: special.afc ?? 0,
    compras_factura: special.compras_factura_1pct ?? 0,
    donacion_alimentos: special.donacion_alimentos ?? 0,
  };
  return casillas;
}

export function exportJson(canonical, result) {
  ensureExportDir();
  const id = canonical.metadata?.sessionId ?? canonical.metadata?.cc ?? "export";
  const filename = `declaracion_${id}_${Date.now()}.json`;
  const path = join(EXPORT_DIR, filename);
  const payload = {
    exportedAt: new Date().toISOString(),
    formulario: "210",
    canonical,
    casillas: buildCasillaMap(canonical),
    result,
  };
  writeFileSync(path, JSON.stringify(payload, null, 2));
  return { path, filename, content: payload };
}

export function exportXml(canonical, result) {
  ensureExportDir();
  const casillas = buildCasillaMap(canonical);
  const id = canonical.metadata?.sessionId ?? canonical.metadata?.cc ?? "export";
  const filename = `declaracion_${id}_${Date.now()}.xml`;
  const path = join(EXPORT_DIR, filename);

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Formulario210 xmlns="urn:dian:formulario210">',
    `  <Identificacion cc="${escapeXml(casillas.identificacion)}" nombre="${escapeXml(casillas.nombre)}" anio="${casillas.anio_gravable}"/>`,
    "  <CedulaGeneral>",
    `    <Casilla32>${casillas.casilla32}</Casilla32>`,
    `    <Casilla33Salud>${casillas.casilla33_salud}</Casilla33Salud>`,
    `    <Casilla33Pension>${casillas.casilla33_pension}</Casilla33Pension>`,
    `    <Casilla36>${casillas.casilla36}</Casilla36>`,
    `    <Casilla38>${casillas.casilla38}</Casilla38>`,
    `    <Casilla40>${casillas.casilla40}</Casilla40>`,
    "  </CedulaGeneral>",
    "  <Patrimonio>",
    `    <Inmuebles>${casillas.patrimonio_inmuebles}</Inmuebles>`,
    `    <Cuentas>${casillas.patrimonio_cuentas}</Cuentas>`,
    `    <Vehiculos>${casillas.patrimonio_vehiculos}</Vehiculos>`,
    `    <Deudas>${casillas.patrimonio_deudas}</Deudas>`,
    "  </Patrimonio>",
    "  <Deducciones>",
    `    <Dependientes>${casillas.dependientes}</Dependientes>`,
    `    <SaludPrepagada>${casillas.salud_prepagada}</SaludPrepagada>`,
    `    <InteresesVivienda>${casillas.intereses_vivienda}</InteresesVivienda>`,
    `    <AFC>${casillas.afc}</AFC>`,
    `    <ComprasFactura>${casillas.compras_factura}</ComprasFactura>`,
    "  </Deducciones>",
  ];

  if (result) {
    lines.push(
      "  <Resultado>",
      `    <ObligadoDeclarar>${result.obligadoDeclarar}</ObligadoDeclarar>`,
      `    <ImpuestoNeto>${result.impuestoNeto}</ImpuestoNeto>`,
      `    <Retenciones>${result.retenciones}</Retenciones>`,
      `    <SaldoAPagar>${result.saldoAPagar}</SaldoAPagar>`,
      `    <SaldoAFavor>${result.saldoAFavor}</SaldoAFavor>`,
      `    <FechaLimite>${escapeXml(result.fechaLimite ?? "")}</FechaLimite>`,
      "  </Resultado>",
    );
  }

  lines.push("</Formulario210>");
  const content = lines.join("\n");
  writeFileSync(path, content);
  return { path, filename, content };
}

export function exportPdf(canonical, result) {
  ensureExportDir();
  const id = canonical.metadata?.sessionId ?? canonical.metadata?.cc ?? "export";
  const filename = `declaracion_${id}_${Date.now()}.pdf`;
  const path = join(EXPORT_DIR, filename);
  const casillas = buildCasillaMap(canonical);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => {
      const buffer = Buffer.concat(chunks);
      writeFileSync(path, buffer);
      resolve({ path, filename, size: buffer.length });
    });
    doc.on("error", reject);

    doc.fontSize(18).text("ColRenta-RS — Resumen Declaración", { align: "center" });
    doc.fontSize(12).text("Formulario 210 • Personas Naturales", { align: "center" });
    doc.moveDown();
    doc.fontSize(10);
    doc.text(`Declarante: ${casillas.nombre}`);
    doc.text(`Cédula: ${casillas.identificacion}`);
    doc.text(`Año gravable: ${casillas.anio_gravable}`);
    doc.text(`Generado: ${new Date().toLocaleString("es-CO")}`);
    doc.moveDown();

    doc.fontSize(11).text("Ingresos", { underline: true });
    doc.fontSize(10);
    doc.text(`Casilla 32 (Salarios): ${cop(casillas.casilla32)}`);
    doc.text(`Casilla 36 (Honorarios): ${cop(casillas.casilla36)}`);
    doc.text(`Casilla 38 (Capital): ${cop(casillas.casilla38)}`);
    doc.text(`Casilla 40 (Dividendos): ${cop(casillas.casilla40)}`);
    doc.moveDown();

    doc.fontSize(11).text("Patrimonio", { underline: true });
    doc.fontSize(10);
    const patBruto =
      casillas.patrimonio_inmuebles +
      casillas.patrimonio_cuentas +
      casillas.patrimonio_vehiculos;
    doc.text(`Activos totales: ${cop(patBruto)}`);
    doc.text(`Deudas: ${cop(casillas.patrimonio_deudas)}`);
    doc.text(`Patrimonio líquido: ${cop(patBruto - casillas.patrimonio_deudas)}`);
    doc.moveDown();

    if (result) {
      doc.fontSize(11).text("Resultado tributario", { underline: true });
      doc.fontSize(10);
      doc.text(`Obligado a declarar: ${result.obligadoDeclarar ? "SÍ" : "NO"}`);
      doc.text(`Impuesto neto: ${cop(result.impuestoNeto)}`);
      doc.text(`Retenciones: ${cop(result.retenciones)}`);
      if (result.saldoAPagar > 0) {
        doc.fillColor("red").text(`Saldo a PAGAR: ${cop(result.saldoAPagar)}`);
      } else {
        doc.fillColor("green").text(`Saldo a FAVOR: ${cop(result.saldoAFavor)}`);
      }
      doc.fillColor("black");
      if (result.fechaLimite) doc.text(`Fecha límite: ${result.fechaLimite}`);
    }

    doc.moveDown(2);
    doc.fontSize(8).fillColor("gray").text(
      "Documento generado localmente por ColRenta-RS. No sustituye la presentación oficial ante la DIAN.",
      { align: "center" },
    );
    doc.end();
  });
}

export async function exportAll(canonical, result) {
  const json = exportJson(canonical, result);
  const xml = exportXml(canonical, result);
  const pdf = await exportPdf(canonical, result);
  return { json, xml, pdf };
}