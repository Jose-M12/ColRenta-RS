# ColRenta-RS — Usage Cheat Sheet

One-page reference. Full details: [usage_instructions.md](usage_instructions.md).

---

## Install & Run

```bash
cd /work/scripts/Income_Tax_return_Colombia
npm install
npm run web      # → http://127.0.0.1:3847
npm run cli      # terminal wizard
npm run demo     # dummy data end-to-end
npm test         # 27 integration checks
```

---

## npm Scripts

| Command | What it does |
|---------|--------------|
| `npm run web` | Start local web server (port 3847) |
| `npm run cli` | Interactive terminal wizard |
| `npm run demo` | Run Carlos Rodríguez demo + save + export |
| `npm test` | Full integration test suite |
| `npm run calculate` | Pipe JSON to engine (`--demo`, `--file`, `--save`, `--export`) |

---

## Web UI — Launch Options

| Button | Action |
|--------|--------|
| **Nueva declaración** | Step-by-step wizard |
| **Cargar sesión** | Pick saved session from DB |
| **Cargar datos demo** | Pre-fill + calculate Carlos Rodríguez |
| **Configuración** | Set tax year (2024/2025/2026) |

**Wizard steps:** Perfil → Ingresos → Patrimonio → Deducciones → Revisión

**After calculate:** Export JSON / XML / PDF · Guardar sesión

---

## Terminal CLI — Main Menu

| # | Option |
|---|--------|
| 1 | Nueva declaración |
| 2 | Cargar sesión guardada |
| 3 | Datos de demostración |
| 4 | Configuración |
| 5 | Registro de auditoría |
| 6 | OCR/LLM (disabled) |
| 7 | Salir |

**Flags:** `node cli/wizard.mjs --demo` skips menu, runs demo only.

---

## Key Casillas (Formulario 210)

| Casilla | Field |
|---------|-------|
| 32 | Salarios brutos |
| 33 | Aportes salud / pensión |
| 36 | Honorarios |
| 38 | Renta de capital |
| 40 | Dividendos |
| 42 | Pensiones |

---

## API Endpoints (localhost:3847)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/config` | Read config |
| PUT | `/api/config` | Update tax year / UVT |
| GET | `/api/sessions` | List sessions |
| GET | `/api/sessions/:id` | Load session |
| POST | `/api/sessions` | Save session |
| POST | `/api/calculate` | Calculate declaration |
| GET | `/api/export/:fmt/:id` | Export `json` / `xml` / `pdf` |
| GET | `/api/audit` | Audit log |
| GET | `/api/demo` | Dummy JSON |

---

## File Locations

| Path | Contents |
|------|----------|
| `data/colrenta.db` | Sessions, config, audit log |
| `data/exports/` | JSON, XML, PDF exports |
| `data/dummy.json` | Demo dataset |
| `data/instructivo.json` | DIAN help text |

---

## Demo Expected Output

```
Obligado: SÍ
Impuesto neto: $53.777.746
Saldo a PAGAR: $34.097.746
Fecha límite: 2025-10-15
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Port 3847 in use | `fuser -k 3847/tcp` then `npm run web` |
| Engine import error | `npm install` (runs patch script) |
| Empty sessions | Run `npm run demo` or complete a declaration |
| Rust won't build | Install `build-essential`; use Node CLI meanwhile |

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3847` | Web server port |
| `HOST` | `127.0.0.1` | Bind address (local only) |