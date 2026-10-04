# CHECKPOINT — Paso 2

HECHO: Implementado POST /api/enlaces/conexion-nodo y filtro GET /api/enlaces?nodoId=UUID. Normaliza EMITE/RECIBE a emisor→receptor, valida nodos vivos, dispositivos vivos/no retirados y pertenencia, y realiza upsert por pareja física en una transacción Serializable con hasta tres intentos ante P2034. Preserva RX existente y recalcula estadoEnlace. DTO comparte las métricas de CreateEnlaceDto y rechaza estadoEnlace del cliente. La validación de dispositivos retirados también aplica a create/update legacy; update revalida los extremos conservados si se cambia de nodo.

VERIFICADO:
- RED: nueva suite conexion-nodo ejecutada antes de implementar: 19 fallos por método ausente, filtro ausente y aceptación de retirados.
- GREEN: `pnpm --filter @compuzells/api test -- --runInBand --coverage --collectCoverageFrom=enlaces/enlaces.service.ts --collectCoverageFrom=enlaces/dto/conexion-nodo.dto.ts`: EXIT 0, 5 suites y 61 pruebas aprobadas. Cobertura conjunta de estos dos archivos: 97.6% statements, 81.75% branches, 100% funciones, 99.15% líneas. No es cobertura de toda la API.
- `pnpm --filter @compuzells/api build`: EXIT 0.
- `node scripts/test-conexion-nodo-api.cjs`: EXIT 0 contra API/PostgreSQL locales. Crear EMITE→201 y repetir RECIBE→201 mismo ID; dos POST simultáneos→mismo ID y una fila viva; RX preservado y agregado validado por CHECK real; edición conserva ID; colisión→409; ID ausente→404; retirados/borrados/ajenos/self/nodo ausente/DTO inválido→400; filtro en ambos extremos; borrar y recrear no resucita el anterior. Fixtures UUID exclusivas eliminadas al finalizar, resultado cleaned=true.
- `curl.exe --fail --silent http://localhost:3000/api/health`: 200, status=ok.
- `git diff --check -- services/api/src/enlaces` y `node --check scripts/test-conexion-nodo-api.cjs`: EXIT 0.
- Se revisó el diff del servicio frente a una copia tomada al comenzar esta etapa, preservando las modificaciones anteriores.

DÓNDE QUEDÓ: Modificados services/api/src/enlaces/enlaces.service.ts y enlaces.controller.ts. Añadidos dto/conexion-nodo.dto.ts, dto/conexion-nodo.dto.spec.ts, conexion-nodo.spec.ts y scripts/test-conexion-nodo-api.cjs. Evidencia en paso-2-http.json y este checkpoint. API compilada reiniciada en :3000, proceso Node 30324 iniciado oculto (el servidor anterior había dejado de escuchar). Estado completo en working-tree-paso-2.txt. Sin cambios de esquema, migraciones ni commits; frontend sin modificaciones en esta etapa.

SIGUE: Paso 3 — consumir el endpoint desde Editar nodo, incluyendo enlaceId al editar y tipoMedio RADIOENLACE_RF.

## Contrato y decisiones para el frontend

- URL: POST /api/enlaces/conexion-nodo, rol ADMINISTRADOR y guard JWT existentes.
- Requeridos: perspectivaNodoId y nodoRemotoId UUID, instanciaPropiaId e instanciaRemotaId strings no vacíos (los IDs de topología no son necesariamente UUID), sentido EMITE|RECIBE, tipoMedio enum existente. Para RF usar RADIOENLACE_RF (no RADIOENLACE).
- Opcionales: estadoLeg, frecuenciaGhz, distanciaKm, gananciaTxDb, gananciaRxDb, perdidaDb. Estado TX omitido vuelve a ACTIVO conforme al plan; RX se conserva. Métricas omitidas se conservan al actualizar.
- enlaceId opcional UUID: usar al editar una fila para conservar identidad al cambiar dispositivos o sentido. Debe ser un enlace vivo del nodo de perspectiva. Si la nueva pareja ya corresponde a otro enlace, 409 sin fusionar/borrar datos. Sin enlaceId se hace upsert por pareja emisora/receptora.
- Dedupe se garantiza entre operaciones del NUEVO endpoint con aislamiento Serializable y reintentos. No se añadió índice único global; el CRUD legacy sigue permitiendo su contrato previo y escrituras externas/legacy podrían introducir duplicados. Tampoco se limpian duplicados históricos. Es un límite explícito del alcance sin migración; el índice parcial del paso 2.5 sigue opcional.
- Tras tres conflictos serializables, la API devuelve 409 en español para reintentar, sin bucles indefinidos.

## Skills aplicadas

- tdd-workflow: RED antes del endpoint, GREEN y cobertura >80% conjunta; se respeta la instrucción del plan de no crear commits.
- ai-regression-testing: estados contradictorios, errores Prisma, reintentos limitados, DTO real y concurrencia contra PostgreSQL, además de mocks.
- agent-self-evaluation: exactitud 4/5 (alcance de dedupe documentado), completitud 4/5 (paso 2 completo; índice global opcional omitido), claridad 4/5 (contrato explícito con enlaceId y enum RF), accionabilidad 5/5 (API en ejecución, prueba HTTP repetible y fixtures limpias), concisión 4/5 (evidencia extensa para continuar). Media 4.2/5. Mejoras prioritarias: integrar UI y valorar unicidad global si se amplía el contrato legacy. Evaluación referida al paso 2, no a la función completa.

Se cierra esta etapa conforme a la regla del plan de verificar y dejar checkpoint por paso. Pasos 3–6 pendientes.
