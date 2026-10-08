# Visualizador: ejecución A–E (2026-10-08)

Rama `feat/visualizador-f2b-vistas` en `D:\Compuzells-f2b`. Sin merge ni push a `main`.

## A · Persistencia

- Los upserts de edificios, contenedores, equipos y cables restauran `deleted_at: null`; borrar un equipo también borra sus cables en el servidor.
- La lectura omite cables con extremos borrados. Un cable inválido en el guardado se descarta con aviso para el cliente.
- `packages/db/scripts/reportar-cables-huerfanos.ts` es de solo lectura. Encontró 2 cables huérfanos, ambos en «QA red completa 2026-10-08»; fuera de ese nodo encontró 0. No se reparó el nodo de evidencia.
- Regresión HTTP con Nest, Prisma y esquema PostgreSQL desechable: crear → borrar → restaurar → recargar equipo y cable; cascadas de edificio/contenedor; 9 escenarios aprobados. El esquema temporal se eliminó.
- E2E web aislado con datos servidos por una ruta simulada: 5 equipos/7 cables y 18 equipos/20 cables conservaron los recuentos tras deshacer, rehacer y recargar. Esta prueba cubre la UI y la sincronización del cliente; la regresión HTTP anterior cubre la persistencia real del servidor. No es una sesión autenticada sobre un nodo de producción.

## B · Fichas y comparación

- Las 18 fichas se importaron a la BD en `EN_REVISION`. La consulta posterior `catalogo:importar -- --dry-run --actualizar-fichas` devolvió 77 sin cambios y 0 fichas pendientes de actualizar.
- Las [18 comparaciones foto ↔ dibujo](comparacion-bd/) se capturaron desde las fichas importadas, con zoom 1, DPR 1 y dimensiones SVG declaradas. Se revisaron de forma directa hEX S, NTS-450, IP350, NPB-240 y XTRA4210N; hEX S conserva carcasa oscura, orden dc/SFP/eth1–5 y lateral Mode/USB/Reset.
- El respaldo sin `disposicion` usa color de texto según la luminancia de la carcasa.

## C · Comportamiento eléctrico

- La alimentación bipolar requiere positivo y negativo compatibles; el equipo muestra «Circuito incompleto» si falta un polo.
- Bloqueos y alarmas se calculan al cargar; los cables bloqueados usan trazo rojo punteado y las alarmas aparecen en las fichas afectadas. Los avisos se agrupan por pareja y problema, sin mostrar códigos internos.
- La cabecera distingue «Sitio» y «Topología». Un origen apagado no se anuncia como enlace de datos activo.
- El aviso PoE enlaza a fuentes compatibles del catálogo. La ficha RBGPoE aclara que es pasiva y no eleva 12 V a 48–56 V.

## D · Uso del lienzo

- El menú de doble tap usa coordenadas de ventana y cabe en las esquinas. Hay botón «Ajustar»; nuevos equipos se colocan fuera de otras cajas y se centran.
- El cable seleccionado muestra recorrido, función y voltaje/PoE; sus extremos y el borne pendiente quedan marcados.
- La tabla de nodos muestra tarjetas con las tres acciones en ancho estrecho. La cabecera del lienzo agrupa botones en una fila desplazable y permite plegar la ayuda. Se capturó a [390 px](lienzo-390.png) y [531 px](lienzo-531.png).
- Tutorial y lista usan instrucciones actuales y nombres cortos de marca/modelo.

## E · Tablero y mapa

- La consulta de dispositivos filtra equipos y nodos borrados; tiene prueba de regresión.
- `web:build` copió `maplibre-gl.css` y el servidor local respondió HTTP 200 con `text/css; charset=utf-8`.

## Verificación

- Core: 9 suites, **121/121** pruebas. API: 11 suites, **80/80** pruebas. Mobile TypeScript y exportación web correctos.
- `pnpm audit --json`: 6 avisos en dependencias existentes (2 críticos, 3 altos, 1 moderado); esta tarea no modifica dependencias.
- El script histórico `scripts/test-topologia-canvas-web.cjs` aún espera el antiguo cuadro «Opción para …» y falla en ese selector. Las pruebas de recarga nuevas cubren los flujos solicitados; ese guion histórico requiere actualizar sus selectores para la barra de selección actual.
- La comparación visual y la UI móvil son capturas locales; Android y una sesión E2E autenticada sobre un nodo real siguen siendo aceptación externa.
