# GitHub Setup — ColRenta-RS

Repository: **https://github.com/Jose-M12/ColRenta-RS**

---

## Repository Status

| Item | Status |
|------|--------|
| Local git repo | Initialized in project root |
| Remote `origin` | `git@github.com:Jose-M12/ColRenta-RS.git` |
| Default branch | `main` |
| CI workflow | `.github/workflows/ci.yml` (`npm test` on push) |
| `.gitignore` | node_modules, DB, exports, secrets excluded |

---

## First Push (You — Authentication Required)

### Option A — SSH (recommended if key is on GitHub)

1. Add your SSH public key to GitHub:  
   **Settings → SSH and GPG keys → New SSH key**

   ```bash
   cat ~/.ssh/id_ed25519.pub
   ```

2. Push:

   ```bash
   cd /work/scripts/Income_Tax_return_Colombia
   git push -u origin main
   ```

### Option B — HTTPS + Personal Access Token

1. Create a PAT: GitHub → **Settings → Developer settings → Personal access tokens**  
   Scopes: `repo`

2. Set remote to HTTPS (if not already):

   ```bash
   cd /work/scripts/Income_Tax_return_Colombia
   git remote set-url origin https://github.com/Jose-M12/ColRenta-RS.git
   git push -u origin main
   ```

   Username: `Jose-M12`  
   Password: *your PAT* (not your GitHub password)

### Option C — GitHub CLI

```bash
gh auth login
cd /work/scripts/Income_Tax_return_Colombia
git push -u origin main
```

---

## Verify After Push

1. Open https://github.com/Jose-M12/ColRenta-RS
2. Confirm files: `README.md`, `package.json`, `docs/`, `cli/`, `web/`, etc.
3. Check **Actions** tab — CI should run `npm test` (27 assertions)

---

## Day-to-Day Workflow

```bash
cd /work/scripts/Income_Tax_return_Colombia

# After changes
git status
git add -A
git commit -m "feat: describe your change"
git push
```

---

## Clone on Another Machine

```bash
git clone git@github.com:Jose-M12/ColRenta-RS.git
cd ColRenta-RS
npm install
npm test
npm run web
```

---

## Notes

- This repo is **separate** from `Agents_isolation` (parent `/work` monorepo).
- `data/colrenta.db` and `data/exports/` are gitignored (local PII).
- `npm install` runs `postinstall` to patch `colombia-tax-engine` — required on every clone.