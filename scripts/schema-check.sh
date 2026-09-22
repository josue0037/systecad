#!/usr/bin/env bash
# ============================================================================
# schema-check.sh — COMPUZELLS
# Verificador del flujo schema → API → pantallas.
#
# Uso tras editar packages/db/prisma/schema.prisma:
#   bash scripts/schema-check.sh
#
# Qué hace (sin mutar la BD):
#   1. Asegura que Postgres esté arriba (docker).
#   2. prisma validate  -> falla si el schema está inconsistente.
#   3. prisma generate  -> regenera el cliente @prisma/client (DLL bloquea la
#      API en :3000 en Windows: si falla con EPERM, parar la API y reintentar).
#   4. pnpm typecheck   -> la parte mecánica del flujo "schema → pantallas".
#   5. Te recuerda qué pantallas consumen cada recurso (propagación manual) y
#      que rebuildees la web si cambió algo que renderiza el admin.
#
# NO ejecuta migraciones (eso es manuscrito, ver skill schema-sync). NO toca la BD.
# ============================================================================
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB_DIR="$ROOT/packages/db"
PRISMA="node node_modules/prisma/build/index.js"
FAIL=0

pass() { printf '   \033[32m✔\033[0m %s\n' "$1"; }
fail() { printf '   \033[31m✘\033[0m %s\n' "$1"; FAIL=1; }
info() { printf '\n\033[1m%s\033[0m\n' "$1"; }

echo "◆ schema-check — flujo schema → API → pantallas"

# --- 1. Postgres arriba ------------------------------------------------------
info "1) Postgres (docker)"
if docker ps --format '{{.Names}}' 2>/dev/null | grep -qiE 'compuzells.*db|postgis'; then
  pass "contenedor de BD arriba"
else
  fail "no veo el contenedor de BD — levanta con 'docker compose up -d db'"
fi

# --- 2. prisma validate ------------------------------------------------------
info "2) prisma validate"
LOG=/tmp/schema-check-validate.log
(
  cd "$DB_DIR" && $PRISMA validate >"$LOG" 2>&1
) && pass "schema consistente" || {
  fail "schema INVALIDO — corrige packages/db/prisma/schema.prisma"
  tail -n 30 "$LOG"
}

# --- 3. prisma generate ------------------------------------------------------
info "3) prisma generate"
LOG=/tmp/schema-check-generate.log
(
  cd "$DB_DIR" && $PRISMA generate >"$LOG" 2>&1
) && pass "cliente regenerado" || {
  fail "generate falló — ver detalle abajo"
  tail -n 30 "$LOG"
  if grep -qi EPERM "$LOG"; then
    echo "     → EPERM: el query engine DLL está bloqueado. Para la API en :3000,"
    echo "       reintenta, y vuelve a arrancarla: cd services/api && node dist/main.js"
  fi
}

# --- 4. typecheck global -----------------------------------------------------
info "4) typecheck (turbo)"
if (cd "$ROOT" && pnpm typecheck >/tmp/schema-check-typecheck.log 2>&1); then
  pass "typecheck limpio"
else
  fail "typecheck con errores — ver /tmp/schema-check-typecheck.log"
  tail -n 40 /tmp/schema-check-typecheck.log
fi

# --- 5. Recordatorio de propagación ------------------------------------------
info "5) Recordatorio de propagación manual"
RECURSOS="$(grep -oE '^export (function|const) use[A-Za-z]+\b' "$ROOT/apps/mobile/src/api/resources.ts" | grep -oE 'use[A-Za-z]+')"
for r in $RECURSOS; do
  IMPL=$(grep -rl "$r" "$ROOT/apps/mobile/src/screens/" 2>/dev/null | sed -E "s|.*/screens/||" | tr '\n' ' ' )
  printf '   \033[36m%s\033[0m  →  %s\n' "$r" "${IMPL:-—}"
done

info "6) To-do si cambió render del admin"
echo "   - cd apps/mobile && pnpm web:build   (el servidor :8081 re-sirve dist/,"
echo "     el navegador necesita hard reload: index.html no-store + assets con hash inmutable)"
echo "   - Actualiza Documentacion.txt y el vault Obsidian según el cambio."

if [ "$FAIL" -ne 0 ]; then
  echo ""
  echo "✘ hubo fallos arriba — misión: 4 pasos en verde antes de seguir."
  exit 1
fi
echo ""
echo "✔ schema consistente, cliente y typecheck OK. Falta solo lo manual del paso 5."