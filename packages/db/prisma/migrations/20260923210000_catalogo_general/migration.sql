BEGIN;
CREATE TABLE "entrada_catalogo_general" (
  "id" TEXT PRIMARY KEY, "clave" TEXT NOT NULL UNIQUE, "nombre" TEXT NOT NULL,
  "icono" TEXT, "id_padre" TEXT REFERENCES "entrada_catalogo_general"("id") ON DELETE RESTRICT
);
CREATE TABLE "modelo_catalogo_general" (
  "id" TEXT PRIMARY KEY, "clave" TEXT NOT NULL UNIQUE, "nombre" TEXT NOT NULL,
  "id_clasificacion" TEXT NOT NULL REFERENCES "entrada_catalogo_general"("id") ON DELETE RESTRICT,
  "id_tipo" TEXT NOT NULL REFERENCES "entrada_catalogo_general"("id") ON DELETE RESTRICT,
  "marca" TEXT, "modelo" TEXT, "puertos" TEXT, "voltaje" TEXT, "icono" TEXT, "foto" TEXT, "url_manual" TEXT
);
ALTER TABLE "modelo_dispositivo_topologia" ADD COLUMN "id_catalogo_general_fk" TEXT
  REFERENCES "modelo_catalogo_general"("id") ON DELETE RESTRICT;

-- Consolidación aditiva: no se elimina ni sobrescribe ninguna definición previa.
CREATE FUNCTION pg_temp.catalog_norm(v TEXT) RETURNS TEXT LANGUAGE SQL IMMUTABLE AS
$$ SELECT lower(regexp_replace(btrim(coalesce(v, '')), '\s+', ' ', 'g')) $$;
CREATE TEMP TABLE catalog_classes ON COMMIT DROP AS
SELECT c.id_diagrama_fk AS diagram, substring(c.id FROM length(c.id_diagrama_fk)+2) AS ref, c.nombre AS name, c.icono AS icon
FROM catalogo_topologia c WHERE c.categoria = 'CLASIFICACION'
UNION
SELECT m.id_diagrama_fk, m.id_clasificacion_catalogo, coalesce(c.nombre, nullif(m.id_clasificacion_catalogo,''), 'Sin categoría'), c.icono
FROM modelo_dispositivo_topologia m LEFT JOIN catalogo_topologia c
ON c.id = m.id_diagrama_fk || ':' || m.id_clasificacion_catalogo;
ALTER TABLE catalog_classes ADD COLUMN global_id TEXT;
UPDATE catalog_classes SET global_id = 'gc_' || md5(pg_temp.catalog_norm(name));
INSERT INTO entrada_catalogo_general (id, clave, nombre, icono)
SELECT DISTINCT ON (global_id) global_id, 'category' || chr(31) || pg_temp.catalog_norm(name), name, icon
FROM catalog_classes ORDER BY global_id, (icon IS NULL), diagram, ref;

CREATE TEMP TABLE catalog_types ON COMMIT DROP AS
SELECT c.id_diagrama_fk AS diagram, substring(c.id FROM length(c.id_diagrama_fk)+2) AS ref,
  c.nombre AS name, c.icono AS icon, p.global_id AS parent
FROM catalogo_topologia c JOIN catalog_classes p ON p.diagram=c.id_diagrama_fk AND p.ref=c.id_padre
WHERE c.categoria='TIPO_DISPOSITIVO'
UNION
SELECT m.id_diagrama_fk, m.id_tipo_catalogo, coalesce(c.nombre, nullif(m.id_tipo_catalogo,''), 'Sin tipo'), c.icono, p.global_id
FROM modelo_dispositivo_topologia m JOIN catalog_classes p ON p.diagram=m.id_diagrama_fk AND p.ref=m.id_clasificacion_catalogo
LEFT JOIN catalogo_topologia c ON c.id = m.id_diagrama_fk || ':' || m.id_tipo_catalogo;
ALTER TABLE catalog_types ADD COLUMN global_id TEXT;
UPDATE catalog_types SET global_id = 'gt_' || md5(parent || chr(31) || pg_temp.catalog_norm(name));
INSERT INTO entrada_catalogo_general (id, clave, nombre, icono, id_padre)
SELECT DISTINCT ON (global_id) global_id, 'type' || chr(31) || parent || chr(31) || pg_temp.catalog_norm(name), name, icon, parent
FROM catalog_types ORDER BY global_id, (icon IS NULL), diagram, ref;

CREATE TEMP TABLE catalog_models ON COMMIT DROP AS
SELECT m.*, p.global_id AS category_id, t.global_id AS type_id,
  CASE WHEN pg_temp.catalog_norm(m.marca) <> '' AND pg_temp.catalog_norm(m.modelo) <> ''
    THEN 'model' || chr(31) || pg_temp.catalog_norm(m.marca) || chr(31) || pg_temp.catalog_norm(m.modelo)
    ELSE 'name' || chr(31) || pg_temp.catalog_norm(m.nombre) || chr(31) || pg_temp.catalog_norm(m.marca) || chr(31) || pg_temp.catalog_norm(m.modelo)
  END AS identity_key
FROM modelo_dispositivo_topologia m
JOIN catalog_classes p ON p.diagram=m.id_diagrama_fk AND p.ref=m.id_clasificacion_catalogo
JOIN catalog_types t ON t.diagram=m.id_diagrama_fk AND t.ref=m.id_tipo_catalogo AND t.parent=p.global_id;
INSERT INTO modelo_catalogo_general (id, clave, nombre, id_clasificacion, id_tipo, marca, modelo, puertos, voltaje, icono, url_manual)
SELECT DISTINCT ON (identity_key) 'gm_' || md5(identity_key), identity_key, nombre, category_id, type_id,
 marca, modelo, especificaciones_fabrica->>'ports', especificaciones_fabrica->>'voltage', icono, url_manual
FROM catalog_models ORDER BY identity_key,
 ((marca IS NOT NULL)::int + (modelo IS NOT NULL)::int + (icono IS NOT NULL)::int + (url_manual IS NOT NULL)::int + (especificaciones_fabrica IS NOT NULL)::int) DESC, id;
UPDATE modelo_dispositivo_topologia m SET id_catalogo_general_fk = 'gm_' || md5(c.identity_key)
FROM catalog_models c WHERE c.id=m.id;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM modelo_dispositivo_topologia WHERE id_catalogo_general_fk IS NULL) THEN
   RAISE EXCEPTION 'Hay modelos sin referencia global; se revierte toda la migración';
 END IF;
END $$;
COMMIT;
