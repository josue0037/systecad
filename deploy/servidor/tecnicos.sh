#!/usr/bin/env bash
# Lista de acceso de la beta (antes, la pestaña Tecnicos de la hoja de Google).
# Solo entra quien está aquí; el nombre es el que firma comentarios, validaciones
# y versiones. Los cambios aplican en la siguiente petición del técnico.
#
#   ./tecnicos.sh lista
#   ./tecnicos.sh agregar correo@dominio.com "Nombre Apellido" [validador]
#   ./tecnicos.sh nombre correo@dominio.com "Nombre nuevo"
#   ./tecnicos.sh validador correo@dominio.com si|no
#   ./tecnicos.sh quitar correo@dominio.com
#
# Se corre en el servidor, en deploy/servidor (usa la base de docker compose).
set -euo pipefail
cd "$(dirname "$0")"

# Sin variables de psql en -c: el SQL va por la entrada y los valores como :'variable' (psql los escapa)
sql() { docker compose exec -T db psql -U systecad -d systecad -v ON_ERROR_STOP=1 -q "$@"; }

uso() { sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'; exit 1; }
correo() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//'; }

accion="${1:-}"
case "$accion" in
  lista)
    sql -c "select correo, nombre, case when validador then 'sí' else '' end as validador, coalesce(terminos || ' (' || to_char(terminos_fecha, 'YYYY-MM-DD') || ')', '') as \"aceptó términos\" from tecnico_beta order by nombre;"
    ;;
  agregar)
    [ $# -ge 3 ] || uso
    c=$(correo "$2"); v=false
    [ "${4:-}" = "validador" ] && v=true
    sql -v correo="$c" -v nombre="$3" -v validador="$v" <<'SQL'
insert into tecnico_beta (correo, nombre, validador) values (:'correo', btrim(:'nombre'), :'validador'::boolean)
on conflict (correo) do update set nombre = excluded.nombre, validador = excluded.validador;
SQL
    echo "Listo: $c puede entrar a la beta$([ "$v" = true ] && echo ' y validar')."
    ;;
  nombre)
    [ $# -eq 3 ] || uso
    c=$(correo "$2")
    sql -v correo="$c" -v nombre="$3" <<'SQL'
update tecnico_beta set nombre = btrim(:'nombre') where correo = :'correo';
SQL
    echo "Listo."
    ;;
  validador)
    [ $# -eq 3 ] || uso
    c=$(correo "$2")
    case "$3" in si|sí) v=true ;; no) v=false ;; *) uso ;; esac
    sql -v correo="$c" -v validador="$v" <<'SQL'
update tecnico_beta set validador = :'validador'::boolean where correo = :'correo';
SQL
    echo "Listo."
    ;;
  quitar)
    [ $# -eq 2 ] || uso
    c=$(correo "$2")
    sql -v correo="$c" <<'SQL'
delete from tecnico_beta where correo = :'correo';
SQL
    echo "Listo: $c ya no puede entrar (su sesión se cierra la próxima vez que abra la app)."
    ;;
  *) uso ;;
esac
