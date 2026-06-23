# ColRenta-RS — Usage Instructions

Complete guide for all usage scenarios. Quick reference: [usage_sheetcheat.md](usage_sheetcheat.md).

---

## Table of Contents

1. [Installation](#1-installation)
2. [First Run](#2-first-run)
3. [Web Interface](#3-web-interface)
4. [Terminal CLI](#4-terminal-cli)
5. [Demo Mode](#5-demo-mode)
6. [Configuration](#6-configuration)
7. [Sessions (Save & Load)](#7-sessions-save--load)
8. [Export](#8-export)
9. [Audit Log](#9-audit-log)
10. [Engine CLI (Advanced)](#10-engine-cli-advanced)
11. [REST API (Advanced)](#11-rest-api-advanced)
12. [Integration Tests](#12-integration-tests)
13. [Rust Binary (Optional)](#13-rust-binary-optional)
14. [Troubleshooting](#14-troubleshooting)
15. [Scenario Walkthroughs](#15-scenario-walkthroughs)

---

## 1. Installation

### 1.1 Requirements

| Requirement | Minimum | Recommended |
|-------------|---------|-------------|
| Node.js | 18.0.0 | 20.x LTS |
| npm | 9.x | 10.x |
| OS | Linux, macOS, Windows | Ubuntu 24.04 |
| Disk space | ~50 MB | ~100 MB (with exports) |
| RAM | 256 MB | 512 MB |

Optional for Rust TUI:
- Rust 1.80+
- `build-essential` (gcc, libc dev)

### 1.2 Install Steps

```bash
# Navigate to project
cd /work/scripts/Income_Tax_return_Colombia

# Install dependencies (also runs engine patch)
npm install
```

**What `npm install` does:**
1. Installs `colombia-tax-engine`, `@inquirer/prompts`, `sql.js`, `pdfkit`.
2. Runs `postinstall` → `scripts/patch-engine.mjs` to fix ESM imports in the tax engine.

### 1.3 Verify Installation

```bash
npm test
```

Expected output: `27 passed, 0 failed`.

---

## 2. First Run

### Option A — Web (recommended for visual users)

```bash
npm run web
```

Open in browser: **http://127.0.0.1:3847**

### Option B — Terminal (recommended for keyboard users)

```bash
npm run cli
```

### Option C — Quick demo (no input required)

```bash
npm run demo
```

Prints full calculation for Carlos Rodríguez, saves session, exports JSON/XML/PDF.

---

## 3. Web Interface

### 3.1 Launch Screen

When you open `http://127.0.0.1:3847`, you see four buttons:

| Button | Description |
|--------|-------------|
| **Nueva declaración** | Start empty wizard from step 1 |
| **Cargar sesión** | List and load a previously saved declaration |
| **Cargar datos demo** | Load Carlos Rodríguez dummy data, jump to review, auto-calculate |
| **Configuración** | Set tax year (2024/2025/2026) |

The right sidebar shows **Instructivo DIAN** text for the current step.

### 3.2 Step 1 — Perfil del declarante

1. Check one or more income types:
   - Empleado (salario)
   - Independiente (honorarios)
   - Pensionado
   - Mixto
2. Check additional situations if applicable:
   - Tiene dependientes
   - Patrimonio > umbral (72.000 UVT)
   - Ingresos del exterior
   - Ganancia ocasional
3. Enter **número de cédula** (6–12 digits, no dots).
4. Enter **nombre completo**.
5. Click **Siguiente →**.

### 3.3 Step 2 — Ingresos (Cédula General)

Fields shown depend on profile selection:

**Renta de trabajo (Casillas 32–33)** — if Empleado or Mixto:
- Casilla 32: gross salaries
- Aportes salud / pensión (auto-suggested at 4% when you type casilla 32)
- Retención en la fuente

**Honorarios (Casilla 36)** — if Independiente or Mixto:
- Ingresos por honorarios
- Costos y gastos
- Retención

**Pensiones (Casilla 42)** — if Pensionado:
- Total mesadas del año

**Always visible:**
- Renta de capital (Casilla 38) — arrendamientos
- Dividendos (Casilla 40)

Use values from your **certificado de ingresos y retenciones (Formulario 220)**.

### 3.4 Step 3 — Patrimonio

Enter values as of **December 31** of the tax year:
- Inmuebles
- Cuentas bancarias
- Vehículos
- Deudas vigentes

Patrimonio líquido = activos − deudas. If > 72.000 UVT, wealth tax may apply.

### 3.5 Step 4 — Deducciones

| Field | Limit (2025 UVT) |
|-------|------------------|
| Dependientes | 72 UVT each, max 4 |
| Medicina prepagada | 16 UVT/month |
| Intereses hipoteca | 100 UVT/month |
| AFC | 30% income, max 3.800 UVT |
| Factura electrónica | 1% of purchases, max 240 UVT |

### 3.6 Step 5 — Revisión y cálculo

1. Review summary table (declarante, ingresos, patrimonio líquido).
2. Click **Calcular declaración**.
3. Results appear below:
   - Obligado a declarar
   - Impuesto neto renta
   - Retenciones
   - Saldo a PAGAR or Saldo a FAVOR
   - Fecha límite

**Post-calculation actions:**
- **Exportar JSON** — full data + casillas
- **Exportar XML** — DIAN-oriented casilla XML
- **Exportar PDF** — printable summary
- **Guardar sesión** — persist to `data/colrenta.db`

The preview bar in the sidebar updates with saldo a pagar/favor.

### 3.7 Navigation

- **← Anterior** — go back one step
- **Siguiente →** — advance (on step 5: triggers calculation)
- Progress dots at top show current step

---

## 4. Terminal CLI

### 4.1 Start

```bash
npm run cli
```

### 4.2 Main Menu

```
1) Nueva declaración (asistente paso a paso)
2) Cargar sesión guardada
3) Ejecutar con datos de demostración
4) Configuración (año gravable, motor)
5) Ver registro de auditoría
6) Importar OCR/LLM (próximamente)  [disabled]
7) Salir
```

Use **arrow keys** to select, **Enter** to confirm.

### 4.3 Nueva declaración — Full Flow

1. **Perfil:** checkbox selection for income types and flags; enter cédula and name.
2. **Trabajo** (if empleado/mixto): casilla 32, aportes, retención. Enter `0` to skip.
3. **Honorarios** (if independiente/mixto): casilla 36, costos, retención.
4. **Pensiones** (if pensionado): total mesadas.
5. **Capital** (optional confirm): casilla 38.
6. **Dividendos** (optional confirm): casilla 40.
7. **Patrimonio:** inmuebles, cuentas, vehículos, deudas.
8. **Deducciones:** dependientes, prepagada, intereses, AFC, factura, GMF, donaciones.
9. **Confirm** calculation.
10. **Results** printed with DIAN instructivo.
11. **Prompt:** save session? export JSON/XML/PDF?

Each step shows the **Instructivo DIAN** panel with official guidance text.

### 4.4 Keyboard Tips

- Arrow keys / number keys: navigate menus
- `Ctrl+C`: cancel (graceful exit)
- Default values shown in brackets — press Enter to accept

---

## 5. Demo Mode

### 5.1 Terminal

```bash
npm run demo
```

Equivalent to menu option 3. Uses `data/dummy.json`:

| Field | Value |
|-------|-------|
| Name | Carlos Rodríguez |
| CC | 1234567890 |
| Salarios | $180.000.000 |
| Honorarios | $60.000.000 |
| Capital | $48.000.000 |
| Dividendos | $80.000.000 |
| Patrimonio líquido | $460.000.000 |

Automatically saves session and exports all three formats.

### 5.2 Web

Click **Cargar datos demo** on launch screen.

### 5.3 Engine CLI

```bash
node engine/calculate.mjs --demo
node engine/calculate.mjs --demo --save --export
```

---

## 6. Configuration

### 6.1 Web

Launch screen → **Configuración** → select year → **Guardar configuración**.

### 6.2 Terminal

Main menu → option **4) Configuración**.

### 6.3 Settings

| Setting | Values | Effect |
|---------|--------|--------|
| `taxYear` | 2024, 2025, 2026 | Sets gravable year in new declarations |
| `engineMode` | `node` | Calculation backend (Rust planned) |
| `uvt` | Auto from year | Used in dependientes deduction |

Stored in `data/colrenta.db` → `config` table.

### 6.4 API

```bash
curl http://127.0.0.1:3847/api/config
curl -X PUT http://127.0.0.1:3847/api/config \
  -H "Content-Type: application/json" \
  -d '{"taxYear":2025,"engineMode":"node","uvt":52374}'
```

---

## 7. Sessions (Save & Load)

### 7.1 What Is a Session?

A session stores:
- Full canonical JSON (all form inputs)
- Calculation result (if calculated)
- Metadata: CC, name, year, timestamps

### 7.2 Save

**Web:** After calculation → **Guardar sesión**

**CLI:** After calculation → confirm "¿Guardar sesión?"

**API:**
```bash
curl -X POST http://127.0.0.1:3847/api/sessions \
  -H "Content-Type: application/json" \
  -d '{"canonical":{...},"result":{...}}'
```

### 7.3 Load

**Web:** Launch → **Cargar sesión** → click session in list

**CLI:** Main menu → option 2 → select from list

**API:**
```bash
curl http://127.0.0.1:3847/api/sessions
curl http://127.0.0.1:3847/api/sessions/<uuid>
```

### 7.4 Storage Location

`data/colrenta.db` (SQLite). Back up this file to preserve your declarations.

---

## 8. Export

### 8.1 Formats

| Format | File | Contents |
|--------|------|----------|
| JSON | `data/exports/declaracion_<id>_<ts>.json` | Canonical + casillas + result |
| XML | `data/exports/declaracion_<id>_<ts>.xml` | Formulario210 with casilla elements |
| PDF | `data/exports/declaracion_<id>_<ts>.pdf` | Human-readable summary |

### 8.2 Web

After calculation, use export buttons. Session must be saved first (or save happens automatically on export).

### 8.3 CLI

After calculation, confirm export when prompted.

### 8.4 API

```bash
curl http://127.0.0.1:3847/api/export/json/<session-id>
curl http://127.0.0.1:3847/api/export/xml/<session-id>
curl http://127.0.0.1:3847/api/export/pdf/<session-id>
```

---

## 9. Audit Log

Every significant action is logged:

| Action | When |
|--------|------|
| `calculate` | Tax engine run |
| `session_save` | Session persisted |
| `session_delete` | Session removed |
| `config_update` | Settings changed |

### View

**CLI:** Main menu → option 5

**API:**
```bash
curl "http://127.0.0.1:3847/api/audit?limit=20"
```

Each entry includes timestamp, session ID (if applicable), action, and details (impuesto neto, CC, etc.).

---

## 10. Engine CLI (Advanced)

Pipe canonical JSON directly to the engine:

```bash
# From file
node engine/calculate.mjs --file data/dummy.json

# From stdin
cat data/dummy.json | node engine/calculate.mjs

# With save and export
node engine/calculate.mjs --demo --save --export
```

Output: JSON with `canonical`, `taxpayer`, `result`, `raw` (full engine output).

---

## 11. REST API (Advanced)

See [technical_report.md §6](technical_report.md#6-rest-api-reference) for full reference.

**Calculate example:**
```bash
curl -X POST http://127.0.0.1:3847/api/calculate \
  -H "Content-Type: application/json" \
  -d @data/dummy.json
```

**Environment variables:**
```bash
PORT=4000 HOST=127.0.0.1 npm run web
```

---

## 12. Integration Tests

```bash
npm test
```

Runs `scripts/test-full.mjs`:
1. Config read/write
2. Calculation with dummy data (6 numeric assertions)
3. Casilla mapping (5 checks)
4. Session save/load (4 checks)
5. Export JSON/XML/PDF (6 checks)
6. Audit log (3 checks)

Exit code 0 = all passed. Use in CI or after code changes.

---

## 13. Rust Binary (Optional)

```bash
# Requires build-essential on Ubuntu
sudo apt install build-essential
cargo build --release
```

Commands:
```bash
./target/release/colrenta tui    # ratatui wizard (falls back to Node CLI)
./target/release/colrenta cli    # Node CLI wizard
./target/release/colrenta web    # Node web server
./target/release/colrenta demo   # demo via engine bridge
```

If TUI fails (no display/linker), set `COLRENTA_FORCE_NODE=1` to use Node CLI.

---

## 14. Troubleshooting

### Port already in use

```
Error: listen EADDRINUSE :::3847
```

```bash
fuser -k 3847/tcp
npm run web
```

### Engine module not found

```
Cannot find module '.../colombia-tax-engine/dist/rules'
```

```bash
npm install   # re-runs patch
# or manually:
node scripts/patch-engine.mjs
```

### Empty session list

Complete a declaration and save, or run `npm run demo`.

### Calculation returns unexpected values

1. Verify tax year in config matches your data.
2. Compare inputs with Formulario 220 certificate.
3. Check `data/dummy.json` for reference values.
4. Run `npm test` to confirm engine integrity.

### PDF export fails

Ensure `pdfkit` is installed: `npm install pdfkit`

### Database corruption

Delete and recreate:
```bash
rm data/colrenta.db
npm run demo   # creates fresh DB with demo session
```

---

## 15. Scenario Walkthroughs

### Scenario A — Employee with only salary

1. `npm run cli` → Nueva declaración
2. Profile: **Empleado** only
3. Casilla 32: your gross salary
4. Aportes: from Formulario 220 (typically 4% each)
5. Retención: from certificate
6. Skip patrimonio (or enter if required)
7. Deducciones: dependientes, prepagada if applicable
8. Calculate → save → export PDF for records

### Scenario B — Independent contractor (honorarios)

1. Profile: **Independiente**
2. Casilla 36: total honorarios
3. Costos: deductible expenses (Art. 107)
4. Or rely on 25% exemption (engine handles automatically)
5. Complete patrimonio and deducciones
6. Calculate

### Scenario C — Mixed income (empleado + honorarios + arriendo)

1. Profile: **Mixto**
2. Fill trabajo, honorarios, and capital sections
3. Use web UI for easier multi-section entry
4. Demo reference: `data/dummy.json` (Carlos Rodríguez)

### Scenario D — Resume work next day

1. `npm run web` or `npm run cli`
2. **Cargar sesión** → select your declaration
3. Review loaded data
4. Recalculate if tax rules or config changed
5. Re-export if needed

### Scenario E — Verify before DIAN filing

1. Load session or run demo
2. Export **XML** and **PDF**
3. Compare casillas with official Formulario 210 PDF
4. Cross-check retenciones with Formulario 220
5. File officially via [DIAN Muisca portal](https://www.dian.gov.co) — ColRenta-RS does not submit electronically

### Scenario F — Developer / CI integration

```bash
npm install
npm test                                    # 27 checks
node engine/calculate.mjs --demo --save     # programmatic
curl -X POST localhost:3847/api/calculate -d @data/dummy.json
```

---

## Support & Further Reading

- Architecture: [technical_report.md](technical_report.md)
- Development history: [project_log.md](project_log.md)
- Tax engine docs: [colombia-tax-engine USAGE.md](https://github.com/camilopiedra92/colombia-tax-engine/blob/main/USAGE.md)