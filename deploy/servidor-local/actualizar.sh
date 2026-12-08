#!/usr/bin/env bash
# Baja lo último de main, construye la beta y reinicia el servicio.
# Uso (desde cualquier carpeta):  ~/systecad/deploy/servidor-local/actualizar.sh
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
ENV_FILE=/etc/systecad/beta.env
cd "$REPO"

if [ "${1:-}" != "--sin-pull" ]; then
  git fetch origin main
  git checkout main
  git pull --ff-only origin main
fi

set -a; [ -r "$ENV_FILE" ] && . "$ENV_FILE"; set +a

corepack enable >/dev/null 2>&1 || true
pnpm install --frozen-lockfile
pnpm --filter @compuzells/core build

# El mismo build que Cloudflare Pages (web:build:beta); CF_PAGES_COMMIT_SHA le pone el commit a version.json
export CF_PAGES_COMMIT_SHA="$(git rev-parse HEAD)"
pnpm --filter mobile web:build:beta

sudo systemctl restart systecad-beta
sleep 2
systemctl --no-pager --lines=5 status systecad-beta
echo "Listo: versión $(git rev-parse --short HEAD)"
