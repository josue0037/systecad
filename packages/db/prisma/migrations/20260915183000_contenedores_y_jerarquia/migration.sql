-- Contenedores y jerarquía: el catálogo declara qué puede contener y qué se conecta;
-- las instancias pueden anidarse dentro de un contenedor (rack, torre, gabinete).

-- Catálogo: flags configurables por modelo
ALTER TABLE "catalogo_dispositivo" ADD COLUMN "es_contenedor" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "catalogo_dispositivo" ADD COLUMN "es_conectable" BOOLEAN NOT NULL DEFAULT true;

-- Backfill con la semántica existente: racks y torres son contenedores sin puertos
UPDATE "catalogo_dispositivo" SET "es_contenedor" = true, "es_conectable" = false
WHERE "tipo_dispositivo" IN ('RACK', 'TORRE');

-- Jerarquía de instancias: hijo apunta a su contenedor. Las posiciones de un hijo
-- son OFFSET relativos al box del padre (ver contrato en el schema).
ALTER TABLE "instancia_dispositivo" ADD COLUMN "instancia_padre_id" UUID;

ALTER TABLE "instancia_dispositivo" ADD CONSTRAINT "instancia_padre_fk"
  FOREIGN KEY ("instancia_padre_id") REFERENCES "instancia_dispositivo"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "instancia_dispositivo_padre_id_idx"
  ON "instancia_dispositivo"("instancia_padre_id");