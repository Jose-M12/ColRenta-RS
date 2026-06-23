#!/usr/bin/env bash
# ColRenta-RS — Push to GitHub via SSH
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REMOTE="git@github.com:Jose-M12/ColRenta-RS.git"
BRANCH="main"

cd "$REPO_DIR"

echo "╔══════════════════════════════════════════════════════════╗"
echo "║  ColRenta-RS — GitHub SSH Push                           ║"
echo "╚══════════════════════════════════════════════════════════╝"
echo ""

# Ensure remote uses SSH
current_url="$(git remote get-url origin 2>/dev/null || true)"
if [[ "$current_url" != "$REMOTE" ]]; then
  if git remote get-url origin &>/dev/null; then
    git remote set-url origin "$REMOTE"
  else
    git remote add origin "$REMOTE"
  fi
  echo "✓ Remote set to: $REMOTE"
fi

# SSH key check
SSH_KEY="${SSH_KEY:-$HOME/.ssh/id_ed25519}"
if [[ ! -r "$SSH_KEY" ]]; then
  echo "✗ Cannot read SSH key: $SSH_KEY"
  echo ""
  echo "Fix permissions (on your machine):"
  echo "  chmod 700 ~/.ssh"
  echo "  chmod 600 ~/.ssh/id_ed25519"
  echo ""
  echo "Add public key to GitHub:"
  echo "  https://github.com/settings/keys"
  echo "  cat ~/.ssh/id_ed25519.pub"
  exit 1
fi

# SSH config for GitHub
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
if ! grep -q "Host github.com" "$HOME/.ssh/config" 2>/dev/null; then
  cat >> "$HOME/.ssh/config" <<EOF

# ColRenta-RS / GitHub
Host github.com
  HostName github.com
  User git
  IdentityFile $SSH_KEY
  IdentitiesOnly yes
EOF
  chmod 600 "$HOME/.ssh/config"
  echo "✓ Added github.com to ~/.ssh/config"
fi

echo "→ Testing SSH connection to GitHub..."
if ssh -T git@github.com 2>&1 | grep -qi "successfully authenticated"; then
  echo "✓ SSH authentication OK"
else
  echo "⚠ SSH test did not confirm auth (may still work for push)"
  echo "  If push fails, add your public key:"
  echo "  ssh-keygen -y -f $SSH_KEY"
  echo "  → https://github.com/settings/keys"
fi

echo ""
echo "→ Pushing to origin/$BRANCH ..."
git push -u origin "$BRANCH"

echo ""
echo "✓ Done! Verify at: https://github.com/Jose-M12/ColRenta-RS"