#!/usr/bin/env bash
# Respaldo de la base de datos a ~/respaldos-systecad (guarda los últimos 14).
# Para que corra cada noche:  crontab -e   y agrega
#   30 2 * * * ~/systecad/deploy/servidor/respaldar.sh
set -euo pipefail
cd "$(dirname "$0")"
DESTINO="$HOME/respaldos-systecad"
mkdir -p "$DESTINO"
ARCHIVO="$DESTINO/systecad-$(date +%Y%m%d-%H%M).sql.gz"
docker compose exec -T db pg_dump -U systecad systecad | gzip > "$ARCHIVO"
ls -1t "$DESTINO"/systecad-*.sql.gz | tail -n +15 | xargs -r rm --
echo "Respaldo: $ARCHIVO"
