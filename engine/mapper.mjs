/**
 * Maps canonical Form210 JSON to colombia-tax-engine TaxPayer format.
 */

/**
 * @param {import('../types/canonical.d.ts').CanonicalForm210} form
 * @returns {import('colombia-tax-engine').TaxPayer}
 */
export function canonicalToTaxPayer(form) {
  const { metadata, cedulas = {}, patrimonio = {}, special = {} } = form;
  const incomes = [];
  const deductions = [];
  const assets = [];
  const liabilities = [];
  const taxCredits = [];

  if (cedulas.trabajo?.casilla32) {
    const t = cedulas.trabajo;
    incomes.push({
      id: "salary",
      description: "Salario / Renta de trabajo",
      category: "renta_trabajo",
      grossValue: t.casilla32,
      healthContribution: t.casilla33_salud ?? 0,
      pensionContribution: t.casilla33_pension ?? 0,
      solidarityFund: t.casilla33_fsp ?? 0,
      withholdingTax: t.retencion ?? 0,
    });
  }

  if (cedulas.honorarios?.casilla36) {
    const h = cedulas.honorarios;
    incomes.push({
      id: "honorarios",
      description: "Honorarios / Servicios independientes",
      category: "honorarios",
      grossValue: h.casilla36,
      costs: h.costos ?? 0,
      healthContribution: h.salud ?? 0,
      pensionContribution: h.pension ?? 0,
      withholdingTax: h.retencion ?? 0,
      hasMoreThanOneEmployee: h.hasMoreThanOneEmployee ?? false,
      preferCostsOverExemption: false,
    });
  }

  if (cedulas.capital?.casilla38) {
    const c = cedulas.capital;
    incomes.push({
      id: "capital",
      description: "Renta de capital / Arrendamientos",
      category: "renta_capital",
      grossValue: c.casilla38,
      costs: c.costos ?? 0,
      withholdingTax: c.retencion ?? 0,
    });
  }

  if (cedulas.dividendos?.casilla40) {
    incomes.push({
      id: "dividendos",
      description: "Dividendos ordinarios",
      category: "dividendos_ordinarios",
      grossValue: cedulas.dividendos.casilla40,
    });
  }

  if (cedulas.pensiones?.casilla42) {
    incomes.push({
      id: "pensiones",
      description: "Pensión de jubilación",
      category: "pensiones",
      grossValue: cedulas.pensiones.casilla42,
      numberOfMesadas: cedulas.pensiones.mesadas ?? 13,
    });
  }

  if (special.dependientes > 0) {
    deductions.push({
      id: "dependientes",
      category: "dependientes",
      description: `${special.dependientes} dependiente(s)`,
      value: special.dependientes * 72 * getUvt(metadata.year),
    });
  }

  if (special.salud_prepagada) {
    deductions.push({
      id: "salud",
      category: "salud_prepagada",
      description: "Medicina prepagada",
      value: special.salud_prepagada,
      monthsReported: 12,
    });
  }

  if (special.intereses_vivienda) {
    deductions.push({
      id: "vivienda",
      category: "intereses_vivienda",
      description: "Intereses crédito hipotecario",
      value: special.intereses_vivienda,
      monthsReported: 12,
    });
  }

  if (special.gmf) {
    deductions.push({
      id: "gmf",
      category: "gmf",
      description: "GMF (4x1000)",
      value: special.gmf,
    });
  }

  if (special.afc) {
    deductions.push({
      id: "afc",
      category: "afc",
      description: "Aportes AFC",
      value: special.afc,
    });
  }

  if (special.compras_factura_1pct) {
    deductions.push({
      id: "factura",
      category: "factura_electronica",
      description: "Compras con factura electrónica (1%)",
      value: special.compras_factura_1pct,
    });
  }

  if (patrimonio.inmuebles) {
    assets.push({
      id: "inmueble",
      category: "inmueble",
      description: "Inmuebles",
      value: patrimonio.inmuebles,
      cadastralValue: patrimonio.inmuebles,
    });
  }

  if (patrimonio.cuentas) {
    assets.push({
      id: "cuentas",
      category: "cuenta_bancaria",
      description: "Cuentas bancarias",
      value: patrimonio.cuentas,
    });
  }

  if (patrimonio.vehiculos) {
    assets.push({
      id: "vehiculos",
      category: "vehiculo",
      description: "Vehículos",
      value: patrimonio.vehiculos,
    });
  }

  if (patrimonio.deudas) {
    liabilities.push({
      id: "deudas",
      description: "Deudas vigentes",
      value: patrimonio.deudas,
      debtType: "hipotecario",
    });
  }

  if (special.donacion_alimentos) {
    taxCredits.push({
      id: "donacion",
      category: "donacion_alimentos",
      description: "Donación alimentos",
      value: special.donacion_alimentos,
    });
  }

  return {
    id: metadata.cc,
    name: metadata.name ?? "Declarante",
    year: metadata.year ?? 2025,
    isResident: metadata.isResident ?? true,
    dependentsCount: special.dependientes ?? 0,
    incomes,
    deductions,
    assets,
    liabilities,
    taxCredits,
  };
}

/** @param {number} year */
function getUvt(year) {
  const uvtTable = { 2024: 47065, 2025: 52374, 2026: 55138 };
  return uvtTable[year] ?? 52374;
}

/**
 * @param {import('colombia-tax-engine').TaxResult} result
 * @returns {object}
 */
export function formatTaxResult(result) {
  const retenciones =
    result.totalWithholdings ??
    result.withholdings ??
    result.totalWithholding ??
    0;
  return {
    obligadoDeclarar: result.isObligatedToFile,
    impuestoRentaTotal: result.totalIncomeTax,
    descuentosTributarios: result.totalTaxCredits ?? 0,
    impuestoNeto: result.netIncomeTax,
    retenciones,
    saldoAPagar: result.balanceToPay > 0 ? result.balanceToPay : 0,
    saldoAFavor:
      result.balanceInFavor ??
      (result.balanceToPay < 0 ? Math.abs(result.balanceToPay) : 0),
    fechaLimite: result.filingDeadline,
    cedulaGeneral: result.cedulaGeneral
      ? {
          rentaLiquida: result.cedulaGeneral.netIncome,
          impuesto: result.cedulaGeneral.tax,
        }
      : null,
    patrimonio: result.wealthTax
      ? { impuesto: result.wealthTax.tax, base: result.wealthTax.taxableBase }
      : null,
    audit: {
      timestamp: new Date().toISOString(),
      engine: "colombia-tax-engine@1.2.0",
    },
  };
}