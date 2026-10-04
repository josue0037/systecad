# Validación del editor de topología — 2026-09-23

Cambios locales: límites y recorte del lienzo; barra de ayuda legible; navegación separada de edición; localización compartida de nodos y conexiones con movimiento reducido; centrado según zoom; panel con etiquetas en español; navegación lateral compacta en pantallas estrechas.

## Evidencia

- `pnpm --filter mobile typecheck`: PASS.
- `pnpm --filter mobile web:build`: PASS.
- `node scripts/test-topologia-canvas-web.cjs`: PASS con Playwright disponible mediante NODE_PATH del runtime de Codex.
- `git diff --check`: PASS (avisos de normalización LF/CRLF).

La prueba reprodujo inicialmente que Mover modificaba el trazado y las coordenadas de un nodo. Tras la corrección comprueba desplazamiento del lienzo sin escrituras PUT, vuelta a edición y arrastre, edición de conexiones, separación del panel y la ayuda, pulso visible y temporal, localización con zoom, movimiento reducido, recarga sin caché y ausencia de errores JavaScript. Usa fixtures e intercepta todas las llamadas API.

Se revisaron capturas de escritorio y de 390 × 844. Los cambios previos del usuario se conservaron.

## Límites

Validación en Edge/Chromium web. No se ejecutaron Android/iOS ni se midió cobertura porcentual. No hubo publicación ni cambios en servicios externos.

## Autoevaluación

| Eje | Nota | Evidencia y mejora posible |
| --- | --- | --- |
| Exactitud | 4/5 | Tipos, build y regresión web pasan; falta comprobación nativa. |
| Completitud | 4/5 | Los comportamientos solicitados tienen comprobación web; ampliar a gestos táctiles reales. |
| Claridad | 4/5 | Modos y filtros explícitos; podría abreviarse más la ayuda contextual. |
| Aplicabilidad | 5/5 | Implementación y prueba reproducible guardadas en el proyecto. |
| Concisión | 4/5 | Animación compartida; CanvasScreen conserva complejidad anterior que podría separarse en otra tarea. |

Promedio: 4.2/5. Sin incidencias críticas detectadas. Entregable local listo para revisión. La valoración coincide con la evidencia disponible, sin presentar la prueba web como validación nativa. Prioridad futura: comprobar Android/iOS y entrada táctil real.
