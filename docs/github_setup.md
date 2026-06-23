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

## First Push — SSH (Recommended)

Remote is already configured as:

```
git@github.com:Jose-M12/ColRenta-RS.git
```

### Step 1 — Ensure SSH key is on GitHub

On **your machine** (where you can read the private key):

```bash
# Show public key (add to GitHub if not already there)
cat ~/.ssh/id_ed25519.pub
# or:
ssh-keygen -y -f ~/.ssh/id_ed25519
```

Add at: **https://github.com/settings/keys** → **New SSH key**

### Step 2 — Fix key permissions (if needed)

```bash
chmod 700 ~/.ssh
chmod 600 ~/.ssh/id_ed25519
```

### Step 3 — Push (one command)

```bash
cd /work/scripts/Income_Tax_return_Colombia
./scripts/push-to-github.sh
```

Or manually:

```bash
cd /work/scripts/Income_Tax_return_Colombia
ssh -T git@github.com          # should say "Hi Jose-M12! ..."
git push -u origin main
```

### From Isolation agent container

If the container key is root-owned and unreadable, run push **from the host**:

```bash
cd ~/Scripts/Development/Isolation   # or your Isolation path
./agent grok-1 run "cd /work/scripts/Income_Tax_return_Colombia && ./scripts/push-to-github.sh"
```

Or clone/push from host directly if `/work` is mounted at a host path.

---

## Alternative — HTTPS + Personal Access Token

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