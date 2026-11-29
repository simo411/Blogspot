#!/usr/bin/env bash
# Create a git-ignored secrets file from its committed example, replacing every
# "change-me" value with a fresh random one. Never overwrites an existing file.
#   scripts/gen-secrets.sh .env.example .env
#   scripts/gen-secrets.sh deploy/k8s/overlays/local/secrets.env.example deploy/k8s/overlays/local/secrets.env
set -euo pipefail
example=$1 target=$2
if [[ -f "$target" ]]; then
  echo "kept existing $target"
  exit 0
fi
python3 - "$example" "$target" <<'PY'
import secrets, sys
src, dst = sys.argv[1], sys.argv[2]
out = []
for line in open(src):
    key, sep, value = line.rstrip("\n").partition("=")
    if sep and not key.lstrip().startswith("#") and value.strip() == "change-me":
        line = f"{key}={secrets.token_urlsafe(32)}\n"
    out.append(line)
with open(dst, "w") as f:
    f.writelines(out)
PY
chmod 600 "$target"
echo "created $target with random secrets"
