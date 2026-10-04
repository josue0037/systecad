# CHECKPOINT — Paso 1

HECHO: Reparado el mapa web. Se sirve el worker ESM real de la versión instalada (MapLibre 6.9.1), su módulo compartido y su CSS desde dist/. web:build ejecuta copy-worker.mjs tras cada export. NodoMapa configura el worker antes de construir el mapa, espera el evento load antes de añadir fuentes/capas, descarta imports pendientes al desmontar y encuadra los nodos. Cada registro dibuja un arco TX y su etiqueta; el overlay muestra emisor, receptor y estado TX sin inventar RX.

VERIFICADO:
- `node scripts/test-nodo-mapa-web.cjs`: RED inicial (404 del worker); evidencia conservada en paso-1-red.json. GREEN final EXIT 0: worker/CSS/shared 200, MIME JavaScript del worker, cinco marcadores, un arco para un registro, clic real sobre el arco abre overlay y Escape lo cierra. Console/page errors: 0. Respuestas HTTP >=400: 0. Sin ERR_FAILED. Ocho cancelaciones ERR_ABORTED de tiles OSM durante reconstrucción inicial; no se presentan como una red sin cancelaciones.
- `node scripts/test-nodo-mapa.cjs`: EXIT 0. Casos: sin enlaces, un arco por registro aunque RX tenga falla, TX verde independiente de RX, dos sentidos opuestos separados, TX en falla con trazo discontinuo y extremos ausentes.
- `pnpm --filter mobile typecheck`: EXIT 0.
- `pnpm --filter mobile web:build`: EXIT 0; copia los tres assets. Bundle final index-4b6ff5babcdccd04ab0b7212148fa7b5.js.
- `git diff --check` del alcance y `node --check` de scripts: EXIT 0.
- Capturas paso-1-mapa.png y paso-1-overlay.png revisadas visualmente: tiles, cinco marcadores, arco verde entre Torre Centro y Torre Norte, etiqueta TX y overlay con dispositivos y estado. Se utilizó un contexto nuevo de Edge/Playwright con login real; no se mutaron nodos ni enlaces.

DÓNDE QUEDÓ: Modificados apps/mobile/src/components/NodoMapa.tsx, apps/mobile/src/components/EnlaceOverlay.tsx y únicamente web:build en apps/mobile/package.json. Añadidos apps/mobile/copy-worker.mjs, scripts/test-nodo-mapa.cjs y scripts/test-nodo-mapa-web.cjs. Evidencia en repro-conexiones/. dist/ recompilado, servido por el servidor existente en :8081. Cambios previos conservados, sin commits. Estado completo en working-tree-paso-1.txt.

SIGUE: Paso 2 — backend de conexión de nodo; resolver concurrencia e identidad al editar según la revisión del paso 0.

## Decisiones y límites

- El plan suponía un worker .js independiente en 6.4.1. El paquete instalado es 6.9.1 y usa worker .mjs con import de maplibre-gl-shared.mjs. La prueba real detectó el segundo archivo faltante y se incluyó en el build.
- Se adopta la opción principal del plan: un solo sentido por registro. No se usa la heurística opcional RX != ACTIVO; los datos RX existentes se conservan en backend pero dejan de dibujarse en este mapa/overlay. El sentido inverso requerirá su propio registro. No hubo migraciones ni cambios de API.
- El CSS procede del mismo paquete instalado, eliminando el CDN latest de esta superficie. Los tiles siguen dependiendo de OpenStreetMap.
- Las pruebas unitarias verifican la geometría/estados con adaptadores; la prueba E2E usa el worker y navegador reales. No se midió porcentaje de cobertura global ni se declara 80%.
- No se implementaron todavía las conexiones en Editar nodo (pasos 2–6).

## Skills y referencias

- tdd-workflow: prueba de worker RED antes del fix y GREEN en navegador después; sin commits por la instrucción expresa del plan.
- e2e-testing y browser-qa: contexto nuevo, login UI, red/consola, capturas y clic real.
- click-path-audit: estado mapReady solo después de load, descarte de import asíncrono de una instancia desmontada, clic → selección → overlay, Escape → cierre.
- ai-regression-testing: estados RX/TX contradictorios y flujos opuestos para evitar validar solo el caso feliz.
- agent-self-evaluation: exactitud 4/5 (tiles cancelados documentados), completitud 4/5 (paso 1 completo; cobertura global no medida), claridad 4/5 (cambio legacy explicitado), accionabilidad 5/5 (build servido y scripts repetibles), concisión 4/5 (detalle técnico conservado para reanudar). Media 4.2/5. Mejora prioritaria: verificar próximo contrato backend con concurrencia real. La evaluación cubre el paso 1, no la función completa.
- Se consultó https://docs.expo.dev/versions/v57.0.0/ antes de editar apps/mobile, conforme a su AGENTS.md.

Se cierra esta etapa conforme a la regla del plan de verificar y dejar checkpoint por paso.
