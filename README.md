# ColRenta-RS v1.0

**Declaración de Renta local y privada para Personas Naturales — Formulario 210 (Colombia)**

ColRenta-RS is an offline-first application for preparing Colombian individual income tax returns (año gravable 2025 / presentación 2026). Inspired by commercial tools like Tributi, it keeps all data on your machine: no cloud uploads, no accounts, no telemetry.

---

## Features

| Feature | Status |
|---------|--------|
| Interactive terminal wizard (DIAN instructivo on every step) | ✅ |
| Web-based wizard with side help panel | ✅ |
| Tax calculation via `colombia-tax-engine` v1.2.0 | ✅ |
| Canonical Form 210 JSON (single source of truth) | ✅ |
| SQLite session persistence (save / load) | ✅ |
| Audit log of every calculation | ✅ |
| Export JSON, XML (casillas), PDF summary | ✅ |
| Configurable tax year & UVT | ✅ |
| Demo dataset (Carlos Rodríguez) | ✅ |
| Integration test suite (27 checks) | ✅ |
| Rust TUI skeleton (requires local `build-essential`) | 🟡 |
| OCR / LLM ingestion | 🔜 Phase 3 |

---

## Quick Start

### Prerequisites

- **Node.js** ≥ 18.0.0
- **npm** (comes with Node)
- Optional: **Rust** 1.80+ and `build-essential` for the native TUI binary

### Install

```bash
cd /work/scripts/Income_Tax_return_Colombia
npm install
```

The `postinstall` script patches `colombia-tax-engine` for Node.js ESM compatibility.

### Run

```bash
# Web UI — open http://127.0.0.1:3847
npm run web

# Interactive terminal wizard
npm run cli

# Demo with pre-filled dummy data (calculate + save + export)
npm run demo

# Full integration test (27 assertions)
npm test
```

---

## Documentation

| Document | Description |
|----------|-------------|
| [docs/technical_report.md](docs/technical_report.md) | Architecture, tech stack, data models, API reference |
| [docs/usage_instructions.md](docs/usage_instructions.md) | Complete usage guide for every scenario |
| [docs/usage_sheetcheat.md](docs/usage_sheetcheat.md) | One-page quick reference |
| [docs/project_log.md](docs/project_log.md) | Development history and current state |
| [docs/github_setup.md](docs/github_setup.md) | GitHub remote, auth, and push instructions |

---

## Project Structure

```
colrenta-rs/
├── cli/wizard.mjs          # Terminal interactive wizard
├── server.mjs              # Web server + REST API
├── engine/
│   ├── calculate.mjs       # Engine subprocess bridge
│   └── mapper.mjs          # Canonical JSON → TaxPayer
├── lib/
│   ├── db.mjs              # SQLite persistence (sql.js)
│   ├── calculate-service.mjs
│   └── export.mjs          # JSON / XML / PDF export
├── web/                    # HTML/CSS/JS wizard
├── data/
│   ├── dummy.json          # Demo dataset
│   ├── instructivo.json    # DIAN help text per step
│   ├── uvt.json            # UVT values by year
│   ├── colrenta.db         # SQLite DB (generated)
│   └── exports/            # Generated export files
├── scripts/
│   ├── test-full.mjs       # Integration tests
│   └── patch-engine.mjs    # npm postinstall patch
├── src/                    # Rust TUI (optional build)
└── docs/                   # Documentation
```

---

## Demo Results (Carlos Rodríguez)

Using `data/dummy.json`:

| Field | Value |
|-------|-------|
| Obligado a declarar | Sí |
| Impuesto neto renta | $53.777.746 |
| Retenciones | $19.680.000 |
| Saldo a PAGAR | $34.097.746 |
| Fecha límite | 2025-10-15 |

---

## Privacy & Security

- All processing is **local** (`127.0.0.1` only for the web server).
- No external API calls during normal operation.
- Session data stored in `data/colrenta.db` on disk.
- Audit trail in the same database.

---

## GitHub

**Repository:** [github.com/Jose-M12/ColRenta-RS](https://github.com/Jose-M12/ColRenta-RS)

```bash
git clone git@github.com:Jose-M12/ColRenta-RS.git
cd ColRenta-RS
npm install && npm test
```

Push setup and authentication: [docs/github_setup.md](docs/github_setup.md)

---

## License

MIT — Tax engine: [colombia-tax-engine](https://github.com/camilopiedra92/colombia-tax-engine) (MIT).

---

## Roadmap

- **Phase 3:** OCR pipeline (`pdfium-render` + `tesseract-rs`) and LLM ingestion (Ollama / API with confidence scores).
- **v1.1:** Pure Rust port of the tax engine; single static `musl` binary distribution.