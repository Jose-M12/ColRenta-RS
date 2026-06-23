# ColRenta-RS — Technical Report

**Version:** 1.0.0  
**Date:** June 23, 2026  
**Scope:** Formulario 210 — Personas Naturales (año gravable 2025 / presentación 2026)

---

## 1. Executive Summary

ColRenta-RS is a local, offline-first tax declaration assistant for Colombian natural persons. It provides two user interfaces (terminal CLI and web browser), a unified canonical data model, integration with the open-source `colombia-tax-engine` calculation library, SQLite persistence, audit logging, and multi-format export.

The design prioritizes **privacy** (no network egress), **auditability** (every calculation logged), and **extensibility** (OCR/LLM ingestion paths documented but not yet implemented).

---

## 2. System Architecture

### 2.1 High-Level Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                         User Interfaces                              │
│  ┌──────────────────────┐    ┌──────────────────────────────────┐ │
│  │  Terminal CLI         │    │  Web UI (HTML/CSS/JS)            │ │
│  │  cli/wizard.mjs       │    │  web/index.html + app.js         │ │
│  │  @inquirer/prompts    │    │  served by server.mjs            │ │
│  └──────────┬───────────┘    └──────────────┬───────────────────┘ │
└─────────────┼───────────────────────────────┼───────────────────────┘
              │                               │
              └───────────────┬───────────────┘
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Application Layer (lib/)                          │
│  calculate-service.mjs  ──► canonical JSON → engine → formatted    │
│  db.mjs                 ──► sessions, config, audit (SQLite)     │
│  export.mjs             ──► JSON, XML, PDF                           │
└─────────────────────────────┬───────────────────────────────────────┘
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Ingestion / Mapping                               │
│  engine/mapper.mjs      Canonical Form210 JSON → TaxPayer            │
│  data/instructivo.json  DIAN guidance per wizard step              │
└─────────────────────────────┬───────────────────────────────────────┘
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Tax Engine (Hybrid)                               │
│  colombia-tax-engine@1.2.0 (Node.js, MIT)                          │
│  Future: pure Rust port (src/engine/mod.rs subprocess bridge)      │
└─────────────────────────────┬───────────────────────────────────────┘
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Persistence & Output                              │
│  data/colrenta.db       SQLite via sql.js                          │
│  data/exports/          Generated JSON, XML, PDF files             │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.2 Design Principles

1. **Single source of truth:** All ingestion paths converge on `CanonicalForm210` JSON.
2. **Engine as oracle:** Business tax logic lives in `colombia-tax-engine`; ColRenta-RS handles UX, persistence, and export.
3. **Local-first:** Web server binds to `127.0.0.1` only; no external requests.
4. **Audit everything:** Every `calculate`, `session_save`, and `config_update` is logged.
5. **Progressive enhancement:** Rust TUI exists as optional native binary; Node.js is the runnable MVP.

---

## 3. Technology Stack

### 3.1 Runtime & Languages

| Component | Technology | Version | Role |
|-----------|------------|---------|------|
| Primary runtime | Node.js | ≥ 18.0.0 | CLI, web server, engine bridge |
| Module system | ES Modules | — | `"type": "module"` in package.json |
| Optional native | Rust | 1.80+ | TUI binary (`colrenta`) |
| Database | SQLite (sql.js) | 1.14.x | WASM SQLite, no native compile |

### 3.2 Dependencies

| Package | Purpose |
|---------|---------|
| `colombia-tax-engine` | Formulario 210 tax calculation (MIT, zero runtime deps) |
| `@inquirer/prompts` | Interactive terminal menus and inputs |
| `sql.js` | Embedded SQLite for sessions/config/audit |
| `pdfkit` | PDF summary generation |

### 3.3 Rust Stack (Optional Build)

| Crate | Purpose |
|-------|---------|
| `ratatui` + `crossterm` | Terminal UI |
| `clap` | CLI argument parsing |
| `serde` / `serde_json` | JSON serialization |
| `anyhow` | Error handling |

**Note:** Rust compilation requires a system C linker (`build-essential` on Ubuntu). The container used for initial development lacked `cc`; Node.js interfaces are the verified runnable path.

### 3.4 Frontend (Web)

- Vanilla HTML5, CSS3, JavaScript (no framework)
- Dark theme, responsive grid layout
- Fetches REST API from same-origin `server.mjs`

---

## 4. Data Model

### 4.1 Canonical Form 210 JSON

The canonical schema is the contract between all subsystems:

```json
{
  "ingestion": {
    "method": "manual",
    "timestamp": "ISO-8601",
    "confidence": 1.0
  },
  "metadata": {
    "cc": "1234567890",
    "name": "Carlos Rodríguez",
    "year": 2025,
    "isResident": true,
    "profiles": ["empleado", "independiente"],
    "sessionId": "uuid-optional"
  },
  "flags": {
    "tieneDependientes": true,
    "patrimonioMayorUmbral": true,
    "ingresosExterior": false,
    "gananciaOcasional": false
  },
  "cedulas": {
    "trabajo": { "casilla32": 180000000, "casilla33_salud": 7200000, ... },
    "honorarios": { "casilla36": 60000000, "costos": 15000000, ... },
    "capital": { "casilla38": 48000000, ... },
    "dividendos": { "casilla40": 80000000 },
    "pensiones": { "casilla42": 0, "mesadas": 13 }
  },
  "patrimonio": {
    "inmuebles": 520000000,
    "cuentas": 80000000,
    "vehiculos": 60000000,
    "deudas": 200000000
  },
  "special": {
    "dependientes": 2,
    "salud_prepagada": 10000000,
    "intereses_vivienda": 18000000,
    "gmf": 600000,
    "afc": 30000000,
    "compras_factura_1pct": 4500000,
    "donacion_alimentos": 5000000
  },
  "issues": []
}
```

### 4.2 Mapper: Canonical → TaxPayer

`engine/mapper.mjs` translates casillas into `colombia-tax-engine` types:

| Canonical path | Engine category |
|----------------|-----------------|
| `cedulas.trabajo` | `renta_trabajo` income |
| `cedulas.honorarios` | `honorarios` income |
| `cedulas.capital` | `renta_capital` income |
| `cedulas.dividendos` | `dividendos_ordinarios` income |
| `cedulas.pensiones` | `pensiones` income |
| `special.dependientes` | `dependientes` deduction |
| `special.salud_prepagada` | `salud_prepagada` deduction |
| `special.intereses_vivienda` | `intereses_vivienda` deduction |
| `special.afc` | `afc` deduction |
| `special.compras_factura_1pct` | `factura_electronica` deduction |
| `special.gmf` | `gmf` deduction |
| `special.donacion_alimentos` | `donacion_alimentos` tax credit |
| `patrimonio.*` | `assets` / `liabilities` |

UVT lookup: `data/uvt.json` — 2024: 47.065, 2025: 52.374, 2026: 55.138 COP.

### 4.3 SQLite Schema

**Table: `config`**
- `key` (TEXT PK), `value` (TEXT)
- Keys: `taxYear`, `engineMode`, `uvt`

**Table: `sessions`**
- `id` (UUID), `cc`, `name`, `year`
- `canonical` (JSON TEXT), `result` (JSON TEXT, nullable)
- `created_at`, `updated_at`

**Table: `audit_log`**
- `id` (AUTOINCREMENT), `session_id` (nullable)
- `action`, `details` (JSON TEXT), `created_at`

Database file: `data/colrenta.db` (gitignored, created on first use).

---

## 5. Module Reference

### 5.1 `lib/calculate-service.mjs`

Central calculation orchestrator:
1. Loads config (tax year).
2. Maps canonical JSON → `TaxPayer`.
3. Calls `TaxEngine.calculate()`.
4. Formats result via `formatTaxResult()`.
5. Appends audit log entry.

### 5.2 `lib/db.mjs`

SQLite operations via `sql.js`:
- `getConfig()` / `setConfig(updates)`
- `saveSession(canonical, result?)` / `getSession(id)` / `listSessions()` / `deleteSession(id)`
- `appendAudit({ sessionId, action, details })` / `listAuditLog(limit)`

### 5.3 `lib/export.mjs`

- `buildCasillaMap(canonical)` — flat casilla dictionary
- `exportJson()` — full canonical + result + casillas
- `exportXml()` — simplified DIAN-oriented XML (`Formulario210` root)
- `exportPdf()` — human-readable summary via PDFKit

Output directory: `data/exports/`

### 5.4 `engine/calculate.mjs`

CLI/subprocess bridge. Reads JSON from stdin or `--file` / `--demo`.
Flags: `--save`, `--export`.

### 5.5 `scripts/patch-engine.mjs`

Postinstall patch: adds `.js` extensions to relative imports in `colombia-tax-engine/dist/` for Node.js ESM compatibility.

### 5.6 `scripts/test-full.mjs`

27-assertion integration test covering config, calculation, casilla mapping, persistence, export, and audit.

---

## 6. REST API Reference

Base URL: `http://127.0.0.1:3847`

| Method | Endpoint | Body | Response |
|--------|----------|------|----------|
| GET | `/api/instructivo` | — | DIAN help JSON |
| GET | `/api/demo` | — | `dummy.json` |
| GET | `/api/config` | — | `{ taxYear, engineMode, uvt }` |
| PUT/POST | `/api/config` | `{ taxYear, engineMode, uvt }` | Updated config |
| GET | `/api/sessions` | — | Array of session summaries |
| GET | `/api/sessions/:id` | — | Full session with canonical + result |
| POST | `/api/sessions` | `{ canonical, result? }` | `{ id, canonical }` |
| DELETE | `/api/sessions/:id` | — | `{ deleted: id }` |
| POST | `/api/calculate` | Canonical JSON (+ optional `autoSave`) | `{ canonical, result, raw, taxpayer }` |
| GET | `/api/export/:format/:sessionId` | — | `{ path, filename, content? }` |
| GET | `/api/audit?limit=50` | — | Array of audit entries |

Static files served from `web/` at `/`, `/styles.css`, `/app.js`.

---

## 7. Tax Engine Integration

### 7.1 Hybrid Mode (Current)

ColRenta-RS uses `colombia-tax-engine` v1.2.0 via Node.js `createRequire()`:

```javascript
const require = createRequire(import.meta.url);
const { TaxEngine } = require("colombia-tax-engine");
const result = TaxEngine.calculate(taxpayer);
```

### 7.2 ESM Compatibility Patch

The published npm package uses extensionless ESM imports (`from './rules'`), which Node.js rejects. `scripts/patch-engine.mjs` rewrites all relative imports to include `.js` extensions. This runs automatically on `npm install`.

### 7.3 Rust Bridge (Future)

`src/engine/mod.rs` pipes canonical JSON to `engine/calculate.mjs` via subprocess. Planned v1.1: port engine logic to pure Rust.

---

## 8. Ingestion Architecture

### 8.1 Path 1 — Manual Wizard (Implemented)

- Terminal: `@inquirer/prompts` step-by-step with DIAN instructivo
- Web: multi-step form with side panel
- Confidence: always 1.0 (user is source of truth)

### 8.2 Path 2 — OCR (Planned)

- Tools: `pdfium-render` + `tesseract-rs`
- Flow: PDF → type detection → field extraction → canonical JSON + per-field confidence
- Fallback: low-confidence fields open manual editor

Placeholder: `src/ingestion/ocr.rs`

### 8.3 Path 3 — LLM (Planned)

- Local: Ollama; Remote: API with strict JSON prompt
- Always returns confidence map; user must approve before engine run

Placeholder: `src/ingestion/llm.rs`

### 8.4 Confidence Thresholds (Designed, Not Yet Active)

| Confidence | Behavior |
|------------|----------|
| < 0.6 | Mandatory manual review |
| 0.6 – 0.85 | Yellow highlight + confirm |
| > 0.85 | Auto-accept with checkbox |

---

## 9. Testing

### 9.1 Integration Test (`npm test`)

Validates against `data/dummy.json` (Carlos Rodríguez):

| Assertion | Expected |
|-----------|----------|
| `obligadoDeclarar` | `true` |
| `impuestoNeto` | `53.777.746` |
| `saldoAPagar` | `34.097.746` |
| `retenciones` | `19.680.000` |
| `fechaLimite` | `2025-10-15` |

Also verifies session round-trip, all three export formats, and audit log entries.

### 9.2 Manual Verification

- CLI: `npm run demo`
- Web: `npm run web` → "Cargar datos demo"
- API: `curl -X POST http://127.0.0.1:3847/api/calculate -d @data/dummy.json`

---

## 10. Deployment

### 10.1 Current (Node.js)

```bash
npm install
npm run web    # or npm run cli
```

### 10.2 Planned (Rust Static Binary)

```bash
cargo build --release --target x86_64-unknown-linux-musl
```

Target: single ~8 MB binary + optional `data/uvt.json`. Distribution via AppImage or `.deb`.

---

## 11. Known Limitations

| Limitation | Workaround |
|------------|------------|
| Rust TUI requires C linker | Use `npm run cli` |
| XML export is simplified, not official DIAN schema | Use for review; official filing via DIAN portal |
| OCR/LLM not implemented | Manual wizard only |
| `colombia-tax-engine` needs postinstall patch | Automatic via `npm install` |
| Web server single-process | Sufficient for local single-user use |

---

## 12. Security Considerations

- Server binds `127.0.0.1` by default (not exposed to LAN).
- No authentication (single-user local tool).
- SQLite file contains PII (cédula, income data) — user responsible for disk encryption/backups.
- No secrets in codebase; no network calls in normal operation.

---

## 13. References

- [colombia-tax-engine](https://github.com/camilopiedra92/colombia-tax-engine) — MIT, v1.2.0
- DIAN Formulario 210 — Declaración de Renta Personas Naturales
- Estatuto Tributario Arts. 330–337 (cédulas), Art. 387 (deducciones), Art. 292-3 (patrimonio)