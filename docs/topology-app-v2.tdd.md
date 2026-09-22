# Evidencia TDD — topology-app v2

Fecha: 2026-09-22

## Fuente y alcance

Los criterios se derivaron de la solicitud de reemplazar la topología interna de Compuzells por `D:\topology-app\topology-app`, incluyendo frontend, API y persistencia. Se preservan mapa de nodos, enlaces RF, reportes, usuarios y documentos.

## Recorridos de usuario

- Como administrador, abro un nodo y uso el lienzo de topology-app para crear edificios, contenedores, dispositivos y conexiones.
- Como administrador, cierro y vuelvo a abrir el nodo y recupero el diagrama desde la API.
- Como administrador, saco un elemento de su padre o lo elimino sin que un payload parcial vacíe el diagrama.
- Como operador, veo el estado del diagrama elevado a falla cuando falla cualquiera de sus dispositivos.

## Evidencia RED / GREEN

- RED: `pnpm --filter @compuzells/api test -- --runInBand topologia.domain.spec.ts` falló porque `./topologia.domain` todavía no existía.
- GREEN: el mismo target pasó inicialmente con 4 pruebas y, tras cubrir ramas, con 8 pruebas.
- Suite API: `pnpm --filter @compuzells/api test -- --runInBand` → 1 suite, 8 pruebas, todas PASS tras retirar las pruebas del backend legado.
- Tipos API: `pnpm --filter @compuzells/api typecheck` → PASS.
- Tipos frontend: `pnpm --filter mobile typecheck` → PASS.
- Build API: `pnpm --filter @compuzells/api build` → PASS.
- Export web: `pnpm --filter mobile web:build` → PASS; bundle web generado.
- Esquema: `pnpm --filter @compuzells/db exec prisma validate` → esquema válido.

## Especificación de pruebas

| # | Garantía | Evidencia | Tipo | Resultado |
|---|---|---|---|---|
| 1 | Una falla domina el estado agregado | `topologia.domain.spec.ts` | unidad | PASS |
| 2 | El override de mantenimiento se respeta sin fallas | `topologia.domain.spec.ts` | unidad | PASS |
| 3 | Un dispositivo no puede tener edificio y contenedor a la vez | `topologia.domain.spec.ts` | unidad | PASS |
| 4 | Una conexión no puede usar el mismo extremo dos veces | `topologia.domain.spec.ts` | unidad | PASS |
| 5 | API y frontend compilan con el contrato integrado | typechecks y builds indicados arriba | integración estática | PASS |

## Cobertura y pendientes

`pnpm --filter @compuzells/api test -- --runInBand topologia.domain.spec.ts --coverage --collectCoverageFrom=topologia/topologia.domain.ts` reportó 100% en statements, branches, functions y lines.

Las migraciones `20260922120000_topology_app_v2` y `20260922130000_replace_legacy_topology` se aplicaron a PostgreSQL local `localhost:5433/compuzells`. La segunda convierte 3 contenedores, 6 dispositivos, 2 conexiones internas y conserva el enlace RF existente; las siete tablas de topología antigua ya no existen. Antes se guardó `D:\compuzells-db-backups\compuzells-before-topology-20260922.dump`.

Los módulos y el canvas anteriores se retiraron del repositorio y se guardaron de forma recuperable en `D:\compuzells-legacy-backups\20260922`. La interfaz nueva usa iconos Lucide y convierte valores de icono antiguos al renderizar. El gesto de arrastre de las cajas ya no captura el tap inicial de sus dispositivos hijos, de modo que aparece la acción «Sacar al lienzo».

El API compilado respondió por HTTP con la cuenta demo local: 5 nodos, 6 dispositivos y 1 enlace RF. Una prueba temporal creó y borró un edificio; otra colocó un dispositivo en un contenedor, lo liberó, releyó el estado y limpió ambos registros temporales. El navegador automatizado no arrancó por un fallo del helper de Windows (`permission path cannot be represented losslessly`); la revisión visual queda inconclusa.
