---
name: schema-sync
description: Flujo para propagar cambios del schema Prisma a la BD, API y pantallas del admin web. Úsalo siempre que se edite packages/db/prisma/schema.prisma (renombrar/borrar columnas, agregar campos/enums/relaciones) para no dejar la app rota a mitad de camino.
---

# Schema ⚡ Pantallas

Cuando el schema de Prisma cambia, todo el stack debe seguirle el paso. Este
skill lo hace en orden y sin romper la BD.

## 1 · Detectar el cambio

- `git diff packages/db/prisma/schema.prisma`: definir EXACTAMENTE qué modelos /
  campos / enums / relaciones cambiaron (nombres de columna snake_case literal +
  `@map` — convención de sync offline).
- Previsualizar el SQL que Prisma generaría (no aplicarlo):
  `cd packages/db && node node_modules/prisma/build/index.js migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script`
  ⚠️ En este repo SIEMPRE saldrán cambios destructivos sobre `geom` (columna
  PostGIS generada en la migración inicial, no declarada en el datamodel):
  Prisma quiere dropear su índice/dafault. ESO NO SE HACE.

## 2 · Migración (reglas fijas de COMPUZELLS)

- **NUNCA** `prisma migrate dev` aquí: rompe por el drift crónico de `geom` y es
  interactivo (no va en scripts).
- Escribir a mano `packages/db/prisma/migrations/<YYYYMMDDHHMMSS>_<nombre>/migration.sql`
  con SOLO los cambios nuevos (nunca DROP/CASCADE sobre otras tablas).
- Aplicar con `migrate deploy` (no hace drift check):
  `cd packages/db && node node_modules/prisma/build/index.js migrate deploy`
- Gotchas aprendidos:
  - Comparaciones de enum dentro de `CASE`/`CHECK` con CAST explícito: sin él,
    error 42883 (`'ACTIVO'::"EstadoEnlace"`).
  - FKs nuevas: `ON DELETE RESTRICT ON UPDATE CASCADE` (patrón del repo).
  - `estado_enlace` de enlaces: CHECK que fuerce coherencia con los legs
    (`enlace_estado_agregado`, ver migración `enlace_direccional`).
  - Si falla: `prisma migrate resolve --rolled-back <nombre>` y corregir el SQL.

## 3 · Regenerar cliente + typecheck

- **Primero detener la API en :3000** si corre (Windows: el query engine DLL
  bloquea `prisma generate` con EPERM).
- `node node_modules/prisma/build/index.js generate` (NO `npx`: red lenta/flaky).
- `pnpm build && pnpm typecheck` desde la raíz del repo.

## 4 · Propagar a la API (services/api)

- **DTOs** (`dto/*.ts`): cada campo nuevo entra como propiedad espejo con sus
  decoradores (`@IsOptional`, `@IsEnum`, `@IsUUID`, `@Type(() => Number)`…).
  Retirar del input lo que la BD/API deba derivar (ej. estado agregado).
- **Service**: agregar selecciones a los `*_INCLUDE` (relations anidadas),
  `toJson`/`asNumber` para Decimal, validación de negocio (pertenencias FK),
  traducción de errores Prisma (P2003→400, P2025→404).
- **Seed** si el demo debe reflejar el cambio.

## 5 · Propagar a las pantallas (apps/mobile)

- **`src/api/resources.ts`**: actualizar la interfaz espejo del modelo (`Enlace`,
  `Nodo`, `Instancia`…) con los campos nuevos; revisar también tipos anidados
  tipo `InstanciaRef`.
- **Screens que consumen el recurso** (grepear el hook `useXxx` / la interfaz):
  campos de formulario, columnas de tabla, badges/pills, y si es geo-visual lo
  que toque dibujar en `NodoMapa` (capas, colores por estado).
- Render con datos nuevos: `import('maplibre-gl').then()` en web; cuidar la
  identidad de props (`useMemo`/`useCallback`) para no reconstruir el mapa
  (eso borra las líneas dibujadas — bug real visto en producción).
- Rebuild web: `cd apps/mobile && pnpm web:build` (el servidor de :8081 vuelve a
  servir `dist/` sin reiniciarse; el navegador necesita **hard reload** porque
  `index.html` es `no-store` y los assets con hash son inmutables).

## 6 · Verificación final

1. `curl -s localhost:3000/api/health` y un par de endpoints del recurso
   (login `admin@compuzells.local` / `CambiarMe123!`).
2. `bash scripts/schema-check.sh` (valida + genera + typecheck, y lista qué
   pantallas consumen el recurso tocado).
3. Confirmar en el navegador con hard reload.

**Regla de oro:** terminado el flujo, la interfaz de `resources.ts` y las
pantallas DEBEN reflejar los campos nuevos — typecheck en verde y la BD migrada
sin DROPs accidentales.