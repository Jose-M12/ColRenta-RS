# ColRenta-RS — Project Log

**Purpose:** Detailed development history for humans and AI agents to understand what was built, decisions made, issues encountered, and where work stopped.

**Last updated:** June 23, 2026  
**Project path:** `/work/scripts/Income_Tax_return_Colombia`  
**Version:** 1.0.0  
**Status:** Phase 0–2 **COMPLETE** · Phase 3 (OCR/LLM) **NOT STARTED**

---

## For AI Agents — Resume Here

If you are picking up this project:

1. **Runnable entry points:** `npm run web`, `npm run cli`, `npm run demo`, `npm test`
2. **Tax engine:** `colombia-tax-engine@1.2.0` via Node.js; requires `scripts/patch-engine.mjs` on install
3. **Database:** `data/colrenta.db` (SQLite via sql.js) — gitignored
4. **Exports:** `data/exports/` — gitignored
5. **Rust TUI:** Source in `src/` but **not compiled** in dev container (no `cc` linker). Node.js is production path.
6. **Next planned work:** Phase 3 OCR/LLM ingestion, or Rust `musl` binary on host with `build-essential`
7. **Verified dummy data results:** impuesto neto 53.777.746 · saldo a pagar 34.097.746 · 27/27 tests pass

---

## Timeline

### Session 1 — June 23, 2026: Project Inception & MVP

#### Context received
- Full design spec for **ColRenta-RS v1.0**: local offline Linux-first Rust TUI for Colombian Formulario 210 (2025 gravable / 2026 filing)
- Inspired by Tributi; must be 100% private, free, extensible
- User request: implement in empty workspace with **two interfaces**:
  1. Interactive terminal shell with DIAN indications/selections
  2. HTML web page
- Include dummy data for full end-to-end demonstration

#### Workspace state at start
- Directory `/work/scripts/Income_Tax_return_Colombia` was **empty**
- Node.js v20.19.2 available
- Rust installed via rustup but **no C linker (`cc`)** in container — Rust binaries cannot compile

#### Phase 0 — Scaffolding (completed)

**Created:**
- `package.json` with scripts and dependencies
- `Cargo.toml` + Rust source skeleton (`src/main.rs`, `cli.rs`, `models/`, `engine/`, `ingestion/`, `cli/ui/tui.rs`)
- `data/dummy.json` — Carlos Rodríguez demo case
- `data/instructivo.json` — DIAN help text per wizard step
- `engine/mapper.mjs` — canonical JSON → `TaxPayer`
- `engine/calculate.mjs` — engine subprocess bridge
- `cli/wizard.mjs` — interactive terminal wizard (`@inquirer/prompts`)
- `server.mjs` — HTTP server for web UI
- `web/index.html`, `web/app.js`, `web/styles.css` — web wizard
- `scripts/patch-engine.mjs` — ESM compatibility fix
- `.gitignore`

#### Issue #1 — colombia-tax-engine ESM imports
- **Problem:** `colombia-tax-engine@1.2.0` uses extensionless imports (`from './rules'`). Node.js ESM rejects these.
- **Solution:** `scripts/patch-engine.mjs` rewrites all `.js` files in `node_modules/colombia-tax-engine/dist/` to add `.js` extensions. Runs on `npm install` via `postinstall`.
- **Alternative tried:** `createRequire()` — still failed because package internally uses ESM.

#### Issue #2 — Rust cannot link
- **Problem:** `error: linker 'cc' not found`
- **Decision:** Node.js as primary runnable runtime; Rust source kept for host builds with `build-essential`.

#### Phase 1 — Manual wizard + engine (completed)

**Terminal CLI features:**
- Launch menu (nueva declaración, demo, salir)
- Profile selection (empleado/independiente/pensionado/mixto)
- Dynamic sections based on profile
- DIAN instructivo panel on every step
- Real-time calculation and formatted COP output

**Web UI features:**
- 6-step wizard with progress bar
- Side panel with instructivo
- Profile checkboxes, dynamic income sections
- Live preview bar
- Calculate via `/api/calculate`

**Dummy data verified:**
| Metric | Value |
|--------|-------|
| Declarante | Carlos Rodríguez (CC 1234567890) |
| Obligado a declarar | Sí |
| Impuesto neto | $53.777.746 |
| Retenciones | $19.680.000 |
| Saldo a PAGAR | $34.097.746 |
| Fecha límite | 2025-10-15 |

#### Issue #3 — Retenciones showing NaN
- **Problem:** `formatTaxResult` used `result.totalWithholdings` but engine returns `totalWithholding`
- **Fix:** Fallback chain: `totalWithholdings ?? withholdings ?? totalWithholding ?? 0`

---

### Session 2 — June 23, 2026: Phase 2 Completion

#### User request
> "okay, go ahead and complete it, then fully test with dummy data to confirm it work"

Interpreted as completing remaining design spec items:
- Persistence (save/load sessions)
- Export (JSON, XML, PDF)
- Audit log
- Config screen
- Full casilla mapping
- Integration tests

#### Phase 2 — Persistence, export, audit (completed)

**New dependencies:**
- `sql.js` — pure JS SQLite (no native compile needed)
- `pdfkit` — PDF generation

**New modules:**
- `lib/db.mjs` — SQLite: config, sessions, audit_log tables
- `lib/calculate-service.mjs` — unified calculate + audit
- `lib/export.mjs` — JSON, XML (Formulario210 casillas), PDF summary
- `data/uvt.json` — UVT values by year
- `scripts/test-full.mjs` — 27-assertion integration test

**CLI enhancements:**
- Menu: load session, config, audit log
- Capital (38) and dividendos (40) collection
- GMF and donación alimentos in deducciones
- Post-calculation: save session + export all formats
- Demo auto-saves and exports

**Web enhancements:**
- Cargar sesión button with session picker
- Configuración panel (tax year)
- Capital and dividendos form sections
- Export JSON/XML/PDF buttons after calculation
- Guardar sesión button

**Server API additions:**
- `GET/PUT /api/config`
- `GET/POST /api/sessions`, `GET/DELETE /api/sessions/:id`
- `GET /api/audit`
- `GET /api/export/:format/:sessionId`

#### Integration test results
```
27 passed, 0 failed
```
Covers: config, calculation (6 numeric checks), casilla mapping (5), persistence (4), export (6), audit (3).

#### Issue #4 — Duplicate server processes
- **Problem:** Multiple `node server.mjs` instances; old server lacked new API routes; port 3847 EADDRINUSE on restart attempts
- **Symptom:** `/api/sessions` returned `API endpoint not found` from stale process
- **Fix:** Kill by PID or `fuser -k 3847/tcp`, restart fresh server
- **Note:** Background task exit codes 1 (EADDRINUSE) and 143 (SIGTERM) are expected during restarts — not bugs

---

### Session 3 — June 23, 2026: Documentation

#### User request
> Create `docs/` with:
> - `technical_report.md`
> - `usage_instructions.md`
> - `usage_sheetcheat.md`
> - project log (this file)
> - professional `README.md`

#### Created
- `README.md` — project overview, quick start, structure, demo results
- `docs/technical_report.md` — architecture, stack, data model, API, security
- `docs/usage_instructions.md` — complete usage for all scenarios
- `docs/usage_sheetcheat.md` — one-page quick reference
- `docs/project_log.md` — this file

---

## File Inventory (Source Only)

```
colrenta-rs/
├── README.md
├── package.json
├── package-lock.json
├── Cargo.toml
├── server.mjs
├── cli/
│   └── wizard.mjs
├── engine/
│   ├── calculate.mjs
│   └── mapper.mjs
├── lib/
│   ├── db.mjs
│   ├── calculate-service.mjs
│   └── export.mjs
├── web/
│   ├── index.html
│   ├── app.js
│   └── styles.css
├── data/
│   ├── dummy.json
│   ├── instructivo.json
│   ├── uvt.json
│   ├── colrenta.db          [generated, gitignored]
│   └── exports/             [generated, gitignored]
├── scripts/
│   ├── patch-engine.mjs
│   └── test-full.mjs
├── src/                     [Rust — optional build]
│   ├── main.rs
│   ├── cli.rs
│   ├── cli/ui/tui.rs
│   ├── engine/mod.rs
│   ├── models/mod.rs
│   └── ingestion/{mod,manual,ocr,llm}.rs
└── docs/
    ├── technical_report.md
    ├── usage_instructions.md
    ├── usage_sheetcheat.md
    └── project_log.md
```

---

## Design Spec vs Implementation

| Spec item | Status | Notes |
|-----------|--------|-------|
| Manual TUI wizard | ✅ | Node CLI primary; Rust TUI skeleton exists |
| Web HTML wizard | ✅ | Full 6-step flow |
| colombia-tax-engine integration | ✅ | v1.2.0 via Node hybrid |
| Canonical JSON | ✅ | Single source of truth |
| DIAN instructivo per screen | ✅ | `data/instructivo.json` |
| Profile branching | ✅ | Empleado/independiente/pensionado/mixto |
| Persistence (rusqlite) | ✅ | sql.js SQLite instead (same purpose) |
| Export XML/JSON/PDF | ✅ | `data/exports/` |
| Audit log | ✅ | Every calculate/save/config |
| Config (UVT year, engine mode) | ✅ | 2024/2025/2026 |
| Cargar sesión | ✅ | CLI + web |
| Demo dummy data | ✅ | Carlos Rodríguez |
| Integration tests | ✅ | 27 assertions |
| OCR ingestion | 🔜 | Placeholder `src/ingestion/ocr.rs` |
| LLM ingestion | 🔜 | Placeholder `src/ingestion/llm.rs` |
| Single musl binary | 🔜 | Needs host build |
| Full official DIAN XML schema | 🔜 | Simplified casilla XML only |
| Real-time calc preview in TUI bottom bar | 🔜 | Web has preview bar; TUI partial |

---

## Known Open Items (Future Work)

### Priority 1 — Phase 3 Ingestion
- [ ] OCR pipeline: `pdfium-render` + `tesseract-rs`
- [ ] Document type detection (220, bank, factura)
- [ ] Per-field confidence scores
- [ ] Low-confidence → manual editor fallback
- [ ] LLM pipeline: Ollama local + API option
- [ ] Shared confidence threshold system (0.6 / 0.85)

### Priority 2 — Rust Native Binary
- [ ] Compile on host with `build-essential`
- [ ] `cargo build --release --target x86_64-unknown-linux-musl`
- [ ] Full ratatui wizard (currently falls back to Node CLI)
- [ ] Pure Rust engine port (v1.1)

### Priority 3 — Production Hardening
- [ ] Official DIAN XML schema compliance
- [ ] Session encryption at rest
- [ ] AppImage / deb packaging
- [ ] CI pipeline (GitHub Actions: `npm test`)

### Priority 4 — UX Polish
- [ ] Real-time calculation preview during wizard steps
- [ ] Collapsible casilla tree on review screen
- [ ] "Enviar a DIAN portal" guide screen
- [ ] GMF / donación fields in web deducciones step

---

## Commands Reference (Copy-Paste)

```bash
cd /work/scripts/Income_Tax_return_Colombia

# Setup
npm install

# Run
npm run web          # http://127.0.0.1:3847
npm run cli          # terminal wizard
npm run demo         # dummy data full pipeline

# Test
npm test             # 27 integration checks

# Troubleshoot server
fuser -k 3847/tcp 2>/dev/null
npm run web

# Re-patch engine if needed
node scripts/patch-engine.mjs
```

---

## Agent Handoff Checklist

Before making changes, verify baseline:

- [ ] `npm test` → 27 passed
- [ ] `npm run demo` → impuesto neto 53.777.746
- [ ] `npm run web` → http://127.0.0.1:3847 loads
- [ ] `data/colrenta.db` exists after demo
- [ ] `data/exports/` contains .json, .xml, .pdf after demo

When adding features:
1. Update canonical JSON schema in `engine/mapper.mjs` if new fields
2. Add audit log entry for new actions in `lib/db.mjs`
3. Extend `scripts/test-full.mjs` with new assertions
4. Update `docs/usage_instructions.md` and `usage_sheetcheat.md`
5. Append to this `project_log.md`

---

## Changelog Summary

| Date | Version | Changes |
|------|---------|---------|
| 2026-06-23 | 0.1.0 | Initial MVP: CLI + web + engine + dummy data |
| 2026-06-23 | 0.2.0 | Engine ESM patch, retenciones fix |
| 2026-06-23 | 1.0.0 | Phase 2: persistence, export, audit, config, tests |
| 2026-06-23 | 1.0.0 | Documentation: README + docs/ directory |

---

### Session 4 — June 23, 2026: GitHub Setup

#### Actions
- Initialized **standalone git repo** in project root (separate from `/work` → `Agents_isolation`)
- Added parent `/work/.gitignore` entry for `scripts/Income_Tax_return_Colombia/`
- Remote: `git@github.com:Jose-M12/ColRenta-RS.git`
- Initial commit: `53feb44` — 37 files, v1.0.0
- Added: `LICENSE` (MIT), `.github/workflows/ci.yml`, `.gitattributes`, enhanced `.gitignore`
- Added: `docs/github_setup.md` with SSH/HTTPS/gh auth instructions

#### Push status
- **Not pushed yet** — SSH key at `/home/agent/.ssh/id_ed25519` not readable by agent user (permission denied). User will authenticate and run `git push -u origin main`.

---

*End of project log. Last action: GitHub repo configured locally; awaiting user authentication to push to https://github.com/Jose-M12/ColRenta-RS*