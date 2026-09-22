-- Convierte la topología anterior a topology-app y retira sus tablas.
-- La copia de seguridad previa al despliegue permite recuperar los registros soft-deleted.
BEGIN;

INSERT INTO "diagrama_topologia" ("id", "id_nodo_fk", "nombre", "latitud", "longitud", "direccion", "estado_operativo", "created_at", "updated_at")
SELECT 'diag_' || n."id"::text, n."id", n."nombre_nodo", n."latitud"::text, n."longitud"::text,
       n."direccion_fisica", n."estado_operativo", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "nodo" n
ON CONFLICT ("id_nodo_fk") DO NOTHING;

INSERT INTO "catalogo_topologia" ("id", "id_diagrama_fk", "categoria", "nombre", "icono", "personalizado")
SELECT DISTINCT 'diag_' || i."id_nodo_fk"::text || ':legacy_cls_' || lower(c."clasificacion"),
       'diag_' || i."id_nodo_fk"::text, 'CLASIFICACION'::"CategoriaCatalogoTopologia", initcap(replace(c."clasificacion", '_', ' ')),
       CASE c."clasificacion" WHEN 'RADIO_RF' THEN 'radio' WHEN 'RED_ACTIVA' THEN 'network'
         WHEN 'ENERGIA' THEN 'energy' ELSE 'package' END, true
FROM "instancia_dispositivo" i
JOIN "catalogo_dispositivo" c ON c."id" = i."id_catalogo_fk"
WHERE i."deleted_at" IS NULL
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "catalogo_topologia" ("id", "id_diagrama_fk", "categoria", "nombre", "icono", "personalizado", "id_padre")
SELECT DISTINCT 'diag_' || i."id_nodo_fk"::text || ':legacy_typ_' || lower(c."clasificacion") || '_' || lower(c."tipo_dispositivo"),
       'diag_' || i."id_nodo_fk"::text, 'TIPO_DISPOSITIVO'::"CategoriaCatalogoTopologia", initcap(replace(c."tipo_dispositivo", '_', ' ')),
       CASE WHEN c."icono" IN ('router', 'network', 'radio', 'server', 'battery', 'cable', 'shield', 'tower', 'camera', 'box')
         THEN CASE c."icono" WHEN 'box' THEN 'package' WHEN 'camera' THEN 'device' ELSE c."icono" END
         ELSE 'device' END,
       true, 'legacy_cls_' || lower(c."clasificacion")
FROM "instancia_dispositivo" i
JOIN "catalogo_dispositivo" c ON c."id" = i."id_catalogo_fk"
WHERE i."deleted_at" IS NULL
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "catalogo_topologia" ("id", "id_diagrama_fk", "categoria", "nombre", "icono", "personalizado")
SELECT DISTINCT 'diag_' || i."id_nodo_fk"::text || ':legacy_ct_' || c."id"::text,
       'diag_' || i."id_nodo_fk"::text, 'TIPO_CONTENEDOR'::"CategoriaCatalogoTopologia", c."nombre_modelo", 'server', true
FROM "instancia_dispositivo" i
JOIN "catalogo_dispositivo" c ON c."id" = i."id_catalogo_fk"
WHERE i."deleted_at" IS NULL AND c."es_contenedor"
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "modelo_dispositivo_topologia"
  ("id", "id_diagrama_fk", "nombre", "id_clasificacion_catalogo", "id_tipo_catalogo",
   "marca", "modelo", "especificaciones_fabrica", "icono", "url_manual")
SELECT DISTINCT 'diag_' || i."id_nodo_fk"::text || ':legacy_model_' || c."id"::text,
       'diag_' || i."id_nodo_fk"::text, c."nombre_modelo",
       'legacy_cls_' || lower(c."clasificacion"),
       'legacy_typ_' || lower(c."clasificacion") || '_' || lower(c."tipo_dispositivo"),
       c."marca", c."modelo", c."caracteristicas",
       CASE c."icono" WHEN 'box' THEN 'package' WHEN 'camera' THEN 'device' ELSE c."icono" END,
       c."url_manual_pdf"
FROM "instancia_dispositivo" i
JOIN "catalogo_dispositivo" c ON c."id" = i."id_catalogo_fk"
WHERE i."deleted_at" IS NULL AND NOT c."es_contenedor"
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "contenedor_topologia"
  ("id", "id_diagrama_fk", "nombre", "numero_inventario", "id_tipo_catalogo",
   "observaciones", "fotos", "posicion_x", "posicion_y")
SELECT 'diag_' || i."id_nodo_fk"::text || ':legacy_' || i."id"::text,
       'diag_' || i."id_nodo_fk"::text, COALESCE(NULLIF(i."nombre", ''), c."nombre_modelo"),
       i."numero_inventario", 'legacy_ct_' || c."id"::text,
       i."notas", COALESCE(i."imagenes", '[]'::jsonb),
       COALESCE(i."posicion_x", 40), COALESCE(i."posicion_y", 40)
FROM "instancia_dispositivo" i
JOIN "catalogo_dispositivo" c ON c."id" = i."id_catalogo_fk"
WHERE i."deleted_at" IS NULL AND c."es_contenedor"
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "dispositivo_topologia"
  ("id", "id_diagrama_fk", "id_modelo_fk", "id_contenedor_fk", "numero_serie", "ubicacion",
   "observaciones", "notas", "fotos", "estado", "configuracion", "puertos", "posicion_x", "posicion_y")
SELECT 'diag_' || i."id_nodo_fk"::text || ':legacy_' || i."id"::text,
       'diag_' || i."id_nodo_fk"::text,
       'diag_' || i."id_nodo_fk"::text || ':legacy_model_' || c."id"::text,
       CASE WHEN parent_cat."es_contenedor" AND parent."deleted_at" IS NULL
         THEN 'diag_' || i."id_nodo_fk"::text || ':legacy_' || parent."id"::text ELSE NULL END,
       i."numero_serie", i."ubicacion_sitio", i."notas", i."notas",
       COALESCE(i."imagenes", '[]'::jsonb), i."estado_instancia",
       COALESCE((
         SELECT jsonb_agg(jsonb_build_object('key', kv.key, 'value', kv.value))
         FROM jsonb_each_text(CASE WHEN jsonb_typeof(i."configuracion") = 'object'
           THEN i."configuracion" ELSE '{}'::jsonb END) kv
       ), '[]'::jsonb),
       COALESCE((
         SELECT jsonb_agg(jsonb_build_object('id', 'legacy_port_' || md5(p.port), 'name', p.port, 'typeId', 'pt_utp'))
         FROM (
           SELECT DISTINCT ci."puerto_origen" AS port FROM "conexion_interna" ci
           WHERE ci."deleted_at" IS NULL AND ci."id_instancia_origen_fk" = i."id"
           UNION
           SELECT DISTINCT ci."puerto_destino" AS port FROM "conexion_interna" ci
           WHERE ci."deleted_at" IS NULL AND ci."id_instancia_destino_fk" = i."id"
         ) p
       ), '[]'::jsonb),
       COALESCE(i."posicion_x", 40), COALESCE(i."posicion_y", 40)
FROM "instancia_dispositivo" i
JOIN "catalogo_dispositivo" c ON c."id" = i."id_catalogo_fk"
LEFT JOIN "instancia_dispositivo" parent ON parent."id" = i."instancia_padre_id"
LEFT JOIN "catalogo_dispositivo" parent_cat ON parent_cat."id" = parent."id_catalogo_fk"
WHERE i."deleted_at" IS NULL AND NOT c."es_contenedor"
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "conexion_topologia"
  ("id", "id_diagrama_fk", "nombre", "id_tipo_cable_catalogo", "color",
   "id_protocolo_catalogo", "id_dispositivo_origen_fk", "puerto_origen",
   "id_dispositivo_destino_fk", "puerto_destino", "etiqueta_fisica")
SELECT 'diag_' || source."id_nodo_fk"::text || ':legacy_' || ci."id"::text,
       'diag_' || source."id_nodo_fk"::text, ci."nombre",
       CASE ci."tipo_cable"::text WHEN 'ENERGIA' THEN 'cable_energia'
         WHEN 'COAXIAL' THEN 'cable_coaxial' ELSE 'cable_utp' END,
       ci."color_cable",
       CASE WHEN ci."protocolo" IS NULL THEN NULL ELSE 'proto_' || lower(ci."protocolo"::text) END,
       'diag_' || source."id_nodo_fk"::text || ':legacy_' || source."id"::text,
       ci."puerto_origen",
       'diag_' || target."id_nodo_fk"::text || ':legacy_' || target."id"::text,
       ci."puerto_destino", ci."etiqueta"
FROM "conexion_interna" ci
JOIN "instancia_dispositivo" source ON source."id" = ci."id_instancia_origen_fk"
JOIN "instancia_dispositivo" target ON target."id" = ci."id_instancia_destino_fk"
JOIN "catalogo_dispositivo" source_cat ON source_cat."id" = source."id_catalogo_fk"
JOIN "catalogo_dispositivo" target_cat ON target_cat."id" = target."id_catalogo_fk"
WHERE ci."deleted_at" IS NULL AND source."deleted_at" IS NULL AND target."deleted_at" IS NULL
  AND source."id_nodo_fk" = target."id_nodo_fk"
  AND NOT source_cat."es_contenedor" AND NOT target_cat."es_contenedor"
ON CONFLICT ("id") DO NOTHING;

ALTER TABLE "enlace_internodo"
  ADD COLUMN "id_dispositivo_emisor_fk" TEXT,
  ADD COLUMN "id_dispositivo_receptor_fk" TEXT;

UPDATE "enlace_internodo" e
SET "id_dispositivo_emisor_fk" = d."id"
FROM "instancia_dispositivo" i
JOIN "dispositivo_topologia" d ON d."id" = 'diag_' || i."id_nodo_fk"::text || ':legacy_' || i."id"::text
WHERE e."id_instancia_emisora_fk" = i."id";

UPDATE "enlace_internodo" e
SET "id_dispositivo_receptor_fk" = d."id"
FROM "instancia_dispositivo" i
JOIN "dispositivo_topologia" d ON d."id" = 'diag_' || i."id_nodo_fk"::text || ':legacy_' || i."id"::text
WHERE e."id_instancia_receptora_fk" = i."id";

DO $$
BEGIN
  IF (SELECT count(*) FROM "instancia_dispositivo" i
      JOIN "catalogo_dispositivo" c ON c."id" = i."id_catalogo_fk"
      WHERE i."deleted_at" IS NULL AND NOT c."es_contenedor")
     <> (SELECT count(*) FROM "dispositivo_topologia" WHERE "id" LIKE '%:legacy_%') THEN
    RAISE EXCEPTION 'La conversión de dispositivos no está completa';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "enlace_internodo" e
    WHERE (e."id_instancia_emisora_fk" IS NOT NULL AND e."id_dispositivo_emisor_fk" IS NULL)
       OR (e."id_instancia_receptora_fk" IS NOT NULL AND e."id_dispositivo_receptor_fk" IS NULL)
  ) THEN
    RAISE EXCEPTION 'Hay enlaces RF sin dispositivo convertido';
  END IF;
END $$;

ALTER TABLE "enlace_internodo"
  ADD CONSTRAINT "enlace_emisor_topologia_fk" FOREIGN KEY ("id_dispositivo_emisor_fk")
    REFERENCES "dispositivo_topologia"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "enlace_receptor_topologia_fk" FOREIGN KEY ("id_dispositivo_receptor_fk")
    REFERENCES "dispositivo_topologia"("id") ON DELETE SET NULL;

ALTER TABLE "enlace_internodo"
  DROP COLUMN "id_instancia_emisora_fk",
  DROP COLUMN "id_instancia_receptora_fk";

DROP TABLE "conexion_interna";
DROP TABLE "instancia_dispositivo";
DROP TABLE "catalogo_dispositivo";
DROP TABLE "campo_personalizado";
DROP TABLE "tipo_dispositivo";
DROP TABLE "clasificacion";
DROP TABLE "icono";
DROP TYPE "ProtocoloConexion";
DROP TYPE "TipoCable";
DROP TYPE "TipoDatoCampo";

COMMIT;
