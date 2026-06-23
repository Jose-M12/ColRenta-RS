/**
 * ColRenta-RS Web Wizard
 */
const STEPS = [
  { key: "launch", label: "Inicio" },
  { key: "profile", label: "Perfil" },
  { key: "cedula", label: "Ingresos" },
  { key: "patrimonio", label: "Patrimonio" },
  { key: "deducciones", label: "Deducciones" },
  { key: "review", label: "Revisión" },
];

const COP = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

let currentStep = 0;
let instructivo = {};
let lastResult = null;
let sessionId = null;
let appConfig = { taxYear: 2025, engineMode: "node", uvt: 52374 };

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

async function init() {
  const [instRes, cfgRes] = await Promise.all([
    fetch("/api/instructivo"),
    fetch("/api/config"),
  ]);
  instructivo = await instRes.json();
  appConfig = await cfgRes.json();
  $("#config-year").value = String(appConfig.taxYear);
  buildProgress();
  bindEvents();
  updateUI();
}

function buildProgress() {
  const el = $("#progress");
  el.innerHTML = STEPS.map(
    (_, i) => `<div class="progress-dot" data-idx="${i}"></div>`,
  ).join("");
}

function bindEvents() {
  $('[data-action="start-wizard"]')?.addEventListener("click", () => {
    currentStep = 1;
    updateUI();
  });

  $('[data-action="load-demo"]')?.addEventListener("click", loadDemo);
  $('[data-action="load-session"]')?.addEventListener("click", showSessionPicker);
  $('[data-action="open-config"]')?.addEventListener("click", toggleConfig);
  $('[data-action="save-config"]')?.addEventListener("click", saveConfig);
  $('[data-action="save-session"]')?.addEventListener("click", saveSession);
  $$("[data-export]").forEach((btn) => {
    btn.addEventListener("click", () => exportDeclaration(btn.dataset.export));
  });

  $("#btn-back").addEventListener("click", () => {
    if (currentStep > 1) {
      currentStep--;
      updateUI();
    }
  });

  $("#btn-next").addEventListener("click", async () => {
    if (currentStep === 5) {
      await calculate();
      return;
    }
    if (currentStep < 5) {
      currentStep++;
      updateUI();
    }
  });

  $$(".checkbox-item input").forEach((input) => {
    input.addEventListener("change", (e) => {
      e.target.closest(".checkbox-item").classList.toggle("checked", e.target.checked);
      if (currentStep === 2) updateIncomeSections();
      updatePreview();
    });
  });

  $$("input[type='number']").forEach((input) => {
    input.addEventListener("input", updatePreview);
  });

  $("#casilla32")?.addEventListener("input", (e) => {
    const v = Number(e.target.value);
    if (v > 0) {
      $("#salud").value = Math.round(v * 0.04);
      $("#pension").value = Math.round(v * 0.04);
    }
    updatePreview();
  });
}

function getProfiles() {
  return [...$("#profiles").querySelectorAll("input:checked")].map((i) => i.value);
}

function getFlags() {
  return [...$("#flags").querySelectorAll("input:checked")].map((i) => i.value);
}

function updateIncomeSections() {
  const profiles = getProfiles();
  const showTrabajo = profiles.includes("empleado") || profiles.includes("mixto");
  const showHonorarios = profiles.includes("independiente") || profiles.includes("mixto");
  const showPensiones = profiles.includes("pensionado");

  $("#section-trabajo").classList.toggle("hidden", !showTrabajo);
  $("#section-honorarios").classList.toggle("hidden", !showHonorarios);
  $("#section-pensiones").classList.toggle("hidden", !showPensiones);
}

function buildCanonical() {
  const profiles = getProfiles();
  const flags = getFlags();
  const cedulas = {};

  const casilla32 = Number($("#casilla32")?.value ?? 0);
  if (casilla32 > 0) {
    cedulas.trabajo = {
      casilla32,
      casilla33_salud: Number($("#salud")?.value ?? 0),
      casilla33_pension: Number($("#pension")?.value ?? 0),
      retencion: Number($("#retencion-trabajo")?.value ?? 0),
    };
  }

  const casilla36 = Number($("#casilla36")?.value ?? 0);
  if (casilla36 > 0) {
    cedulas.honorarios = {
      casilla36,
      costos: Number($("#costos-honorarios")?.value ?? 0),
      retencion: Number($("#retencion-honorarios")?.value ?? 0),
      hasMoreThanOneEmployee: false,
    };
  }

  const casilla42 = Number($("#casilla42")?.value ?? 0);
  if (casilla42 > 0) {
    cedulas.pensiones = { casilla42, mesadas: 13 };
  }

  const casilla38 = Number($("#casilla38")?.value ?? 0);
  if (casilla38 > 0) {
    cedulas.capital = {
      casilla38,
      costos: Number($("#costos-capital")?.value ?? 0),
      retencion: Number($("#retencion-capital")?.value ?? 0),
    };
  }

  const casilla40 = Number($("#casilla40")?.value ?? 0);
  if (casilla40 > 0) {
    cedulas.dividendos = { casilla40 };
  }

  return {
    ingestion: { method: "manual", timestamp: new Date().toISOString(), confidence: 1.0 },
    metadata: {
      cc: $("#cc").value || "0000000000",
      name: $("#name").value || "Declarante",
      year: appConfig.taxYear,
      sessionId: sessionId ?? undefined,
      isResident: true,
      profiles,
    },
    flags: {
      tieneDependientes: flags.includes("dependientes"),
      patrimonioMayorUmbral: flags.includes("patrimonio"),
      ingresosExterior: flags.includes("exterior"),
      gananciaOcasional: flags.includes("ganancia"),
    },
    cedulas,
    patrimonio: {
      inmuebles: Number($("#inmuebles")?.value ?? 0),
      cuentas: Number($("#cuentas")?.value ?? 0),
      vehiculos: Number($("#vehiculos")?.value ?? 0),
      deudas: Number($("#deudas")?.value ?? 0),
    },
    special: {
      dependientes: Number($("#dependientes")?.value ?? 0),
      salud_prepagada: Number($("#salud-prepagada")?.value ?? 0),
      intereses_vivienda: Number($("#intereses")?.value ?? 0),
      afc: Number($("#afc")?.value ?? 0),
      compras_factura_1pct: Number($("#factura")?.value ?? 0),
      gmf: Number($("#gmf")?.value ?? 0),
      donacion_alimentos: Number($("#donacion")?.value ?? 0),
    },
    issues: [],
  };
}

function fillForm(data) {
  const { metadata, flags, cedulas, patrimonio, special } = data;

  $("#cc").value = metadata.cc ?? "";
  $("#name").value = metadata.name ?? "";

  (metadata.profiles ?? []).forEach((p) => {
    const el = $(`#profiles input[value="${p}"]`);
    if (el) { el.checked = true; el.closest(".checkbox-item").classList.add("checked"); }
  });

  const flagMap = {
    dependientes: "tieneDependientes",
    patrimonio: "patrimonioMayorUmbral",
    exterior: "ingresosExterior",
    ganancia: "gananciaOcasional",
  };
  Object.entries(flagMap).forEach(([flag, key]) => {
    if (flags[key]) {
      const el = $(`#flags input[value="${flag}"]`);
      if (el) { el.checked = true; el.closest(".checkbox-item").classList.add("checked"); }
    }
  });

  if (cedulas.trabajo) {
    $("#casilla32").value = cedulas.trabajo.casilla32;
    $("#salud").value = cedulas.trabajo.casilla33_salud ?? 0;
    $("#pension").value = cedulas.trabajo.casilla33_pension ?? 0;
    $("#retencion-trabajo").value = cedulas.trabajo.retencion ?? 0;
  }

  if (cedulas.honorarios) {
    $("#casilla36").value = cedulas.honorarios.casilla36;
    $("#costos-honorarios").value = cedulas.honorarios.costos ?? 0;
    $("#retencion-honorarios").value = cedulas.honorarios.retencion ?? 0;
  }

  if (cedulas.pensiones) {
    $("#casilla42").value = cedulas.pensiones.casilla42;
  }

  if (cedulas.capital) {
    $("#casilla38").value = cedulas.capital.casilla38;
    $("#costos-capital").value = cedulas.capital.costos ?? 0;
    $("#retencion-capital").value = cedulas.capital.retencion ?? 0;
  }

  if (cedulas.dividendos) {
    $("#casilla40").value = cedulas.dividendos.casilla40;
  }

  sessionId = metadata.sessionId ?? null;

  $("#inmuebles").value = patrimonio.inmuebles ?? 0;
  $("#cuentas").value = patrimonio.cuentas ?? 0;
  $("#vehiculos").value = patrimonio.vehiculos ?? 0;
  $("#deudas").value = patrimonio.deudas ?? 0;

  $("#dependientes").value = special.dependientes ?? 0;
  $("#salud-prepagada").value = special.salud_prepagada ?? 0;
  $("#intereses").value = special.intereses_vivienda ?? 0;
  $("#afc").value = special.afc ?? 0;
  $("#factura").value = special.compras_factura_1pct ?? 0;
  if ($("#gmf")) $("#gmf").value = special.gmf ?? 0;
  if ($("#donacion")) $("#donacion").value = special.donacion_alimentos ?? 0;
}

async function loadDemo() {
  const res = await fetch("/api/demo");
  const data = await res.json();
  fillForm(data);
  currentStep = 5;
  updateUI();
  renderReviewSummary(data);
  await calculate();
}

function updatePreview() {
  const form = buildCanonical();
  let totalIngresos = 0;
  if (form.cedulas.trabajo) totalIngresos += form.cedulas.trabajo.casilla32;
  if (form.cedulas.honorarios) totalIngresos += form.cedulas.honorarios.casilla36;
  if (form.cedulas.pensiones) totalIngresos += form.cedulas.pensiones.casilla42;

  if (totalIngresos > 0) {
    $("#preview-value").textContent = `Ingresos: ${COP.format(totalIngresos)}`;
  } else {
    $("#preview-value").textContent = "Complete el formulario";
  }

  if (lastResult && currentStep === 5) {
    const r = lastResult.result;
    if (r.saldoAPagar > 0) {
      $("#preview-value").textContent = `Saldo a pagar: ${COP.format(r.saldoAPagar)}`;
    } else {
      $("#preview-value").textContent = `Saldo a favor: ${COP.format(r.saldoAFavor)}`;
    }
  }
}

function updateUI() {
  $$(".step").forEach((s) => {
    s.classList.toggle("active", Number(s.dataset.step) === currentStep);
  });

  $$(".progress-dot").forEach((dot, i) => {
    dot.classList.toggle("active", i === currentStep);
    dot.classList.toggle("done", i < currentStep);
  });

  const stepKey = STEPS[currentStep]?.key ?? "launch";
  const section = instructivo[stepKey] ?? instructivo.launch;
  $("#instructivo-title").textContent = section.title;
  $("#instructivo-text").textContent = section.text;

  const nav = $("#nav-buttons");
  nav.classList.toggle("hidden", currentStep === 0);

  $("#btn-back").classList.toggle("hidden", currentStep <= 1);
  $("#btn-next").textContent = currentStep === 5 ? "Calcular declaración" : "Siguiente →";

  if (currentStep === 2) updateIncomeSections();
  if (currentStep === 5) {
    const form = buildCanonical();
    renderReviewSummary(form);
  }

  updatePreview();
}

function renderReviewSummary(form) {
  const el = $("#review-summary");
  const rows = [
    ["Declarante", `${form.metadata.name} (CC ${form.metadata.cc})`],
    ["Año gravable", form.metadata.year],
  ];

  if (form.cedulas.trabajo)
    rows.push(["Salarios", COP.format(form.cedulas.trabajo.casilla32)]);
  if (form.cedulas.honorarios)
    rows.push(["Honorarios", COP.format(form.cedulas.honorarios.casilla36)]);
  if (form.cedulas.pensiones)
    rows.push(["Pensiones", COP.format(form.cedulas.pensiones.casilla42)]);
  if (form.cedulas.capital)
    rows.push(["Capital", COP.format(form.cedulas.capital.casilla38)]);
  if (form.cedulas.dividendos)
    rows.push(["Dividendos", COP.format(form.cedulas.dividendos.casilla40)]);

  const patNet =
    (form.patrimonio.inmuebles + form.patrimonio.cuentas + form.patrimonio.vehiculos) -
    form.patrimonio.deudas;
  rows.push(["Patrimonio líquido", COP.format(patNet)]);

  el.innerHTML = rows
    .map(([k, v]) => `<div class="row"><span>${k}</span><span>${v}</span></div>`)
    .join("");
}

async function calculate() {
  const form = buildCanonical();
  $("#btn-next").disabled = true;
  $("#btn-next").textContent = "Calculando…";

  try {
    const res = await fetch("/api/calculate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, autoSave: false }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    lastResult = data;
    sessionId = data.sessionId ?? sessionId;
    $("#export-buttons").classList.remove("hidden");
    const r = data.result;
    const el = $("#calc-results");
    el.classList.remove("hidden");

    const saldoClass = r.saldoAPagar > 0 ? "pay" : "favor";
    const saldoLabel = r.saldoAPagar > 0 ? "Saldo a PAGAR" : "Saldo a FAVOR";
    const saldoVal = r.saldoAPagar > 0 ? r.saldoAPagar : r.saldoAFavor;

    el.innerHTML = `
      <div class="row"><span>Obligado a declarar</span><span>${r.obligadoDeclarar ? "SÍ" : "NO"}</span></div>
      <div class="row"><span>Impuesto neto renta</span><span>${COP.format(r.impuestoNeto)}</span></div>
      <div class="row"><span>Retenciones</span><span>${COP.format(r.retenciones)}</span></div>
      <div class="row"><span>${saldoLabel}</span><span class="amount ${saldoClass}">${COP.format(saldoVal)}</span></div>
      ${r.fechaLimite ? `<div class="row"><span>Fecha límite</span><span>${r.fechaLimite}</span></div>` : ""}
    `;

    updatePreview();
  } catch (err) {
    alert("Error al calcular: " + err.message);
  } finally {
    $("#btn-next").disabled = false;
    $("#btn-next").textContent = "Recalcular";
  }
}

function toggleConfig() {
  $("#config-panel").classList.toggle("hidden");
  $("#session-picker").classList.add("hidden");
}

async function saveConfig() {
  const taxYear = Number($("#config-year").value);
  const uvtMap = { 2024: 47065, 2025: 52374, 2026: 55138 };
  const res = await fetch("/api/config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ taxYear, engineMode: "node", uvt: uvtMap[taxYear] }),
  });
  appConfig = await res.json();
  $("#config-panel").classList.add("hidden");
  alert(`Configuración guardada: año ${appConfig.taxYear}, UVT $${appConfig.uvt.toLocaleString("es-CO")}`);
}

async function showSessionPicker() {
  $("#config-panel").classList.add("hidden");
  const res = await fetch("/api/sessions");
  const sessions = await res.json();
  const el = $("#session-picker");
  if (sessions.length === 0) {
    el.classList.remove("hidden");
    el.innerHTML = "<p>No hay sesiones guardadas.</p>";
    return;
  }
  el.classList.remove("hidden");
  el.innerHTML =
    "<p><strong>Sesiones guardadas:</strong></p>" +
    sessions
      .map(
        (s) =>
          `<button class="btn-secondary session-btn" data-id="${s.id}" style="margin:0.25rem 0;display:block;width:100%;text-align:left;">
            ${s.name} (CC ${s.cc}) — ${s.year}
          </button>`,
      )
      .join("");
  el.querySelectorAll(".session-btn").forEach((btn) => {
    btn.addEventListener("click", () => loadSession(btn.dataset.id));
  });
}

async function loadSession(id) {
  const res = await fetch(`/api/sessions/${id}`);
  const session = await res.json();
  fillForm(session.canonical);
  sessionId = session.id;
  currentStep = 5;
  $("#session-picker").classList.add("hidden");
  updateUI();
  renderReviewSummary(session.canonical);
  if (session.result) {
    lastResult = { canonical: session.canonical, result: session.result };
    const r = session.result;
    const el = $("#calc-results");
    el.classList.remove("hidden");
    const saldoClass = r.saldoAPagar > 0 ? "pay" : "favor";
    const saldoLabel = r.saldoAPagar > 0 ? "Saldo a PAGAR" : "Saldo a FAVOR";
    const saldoVal = r.saldoAPagar > 0 ? r.saldoAPagar : r.saldoAFavor;
    el.innerHTML = `
      <div class="row"><span>Obligado a declarar</span><span>${r.obligadoDeclarar ? "SÍ" : "NO"}</span></div>
      <div class="row"><span>Impuesto neto renta</span><span>${COP.format(r.impuestoNeto)}</span></div>
      <div class="row"><span>Retenciones</span><span>${COP.format(r.retenciones)}</span></div>
      <div class="row"><span>${saldoLabel}</span><span class="amount ${saldoClass}">${COP.format(saldoVal)}</span></div>
    `;
    $("#export-buttons").classList.remove("hidden");
    updatePreview();
  }
}

async function saveSession() {
  if (!lastResult) {
    alert("Calcule primero la declaración.");
    return;
  }
  const res = await fetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      canonical: lastResult.canonical ?? buildCanonical(),
      result: lastResult.result,
    }),
  });
  const saved = await res.json();
  sessionId = saved.id;
  $("#export-status").classList.remove("hidden");
  $("#export-status").textContent = `✓ Sesión guardada: ${saved.id}`;
}

async function exportDeclaration(format) {
  if (!sessionId && !lastResult) {
    alert("Calcule y guarde la sesión primero, o calcule la declaración.");
    return;
  }
  if (!sessionId) await saveSession();
  const res = await fetch(`/api/export/${format}/${sessionId}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  $("#export-status").classList.remove("hidden");
  $("#export-status").textContent = `✓ ${format.toUpperCase()} exportado: ${data.filename}`;
}

init();