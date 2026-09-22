-- AlterTable: Enlaces RF direccionales por leg
-- 1. Columnas de leg y FKs de instancia (nullable por ahora)
ALTER TABLE "enlace_internodo" ADD COLUMN "estado_leg_tx" "EstadoEnlace" NOT NULL DEFAULT 'ACTIVO';
ALTER TABLE "enlace_internodo" ADD COLUMN "estado_leg_rx" "EstadoEnlace" NOT NULL DEFAULT 'ACTIVO';
ALTER TABLE "enlace_internodo" ADD COLUMN "id_instancia_emisora_fk" UUID;
ALTER TABLE "enlace_internodo" ADD COLUMN "id_instancia_receptora_fk" UUID;

-- 2. Backfill: legs heredan el estado agregado actual (no hay datos legacy, pero
--    queda claro y provoca error si falta alguna migración previa)
UPDATE "enlace_internodo" SET "estado_leg_tx" = "estado_enlace", "estado_leg_rx" = "estado_enlace";

-- 3. CHECK: estado_enlace siempre coincide con el peor de los dos legs.
--    `estadoAgregado` en la API y este CHECK comparten la misma regla explícita.
ALTER TABLE "enlace_internodo" ADD CONSTRAINT "enlace_estado_agregado" CHECK (
  "estado_enlace" = CASE
    WHEN "estado_leg_tx" = 'CAIDO'::"EstadoEnlace"    OR "estado_leg_rx" = 'CAIDO'::"EstadoEnlace"    THEN 'CAIDO'::"EstadoEnlace"
    WHEN "estado_leg_tx" = 'DEGRADADO'::"EstadoEnlace" OR "estado_leg_rx" = 'DEGRADADO'::"EstadoEnlace" THEN 'DEGRADADO'::"EstadoEnlace"
    WHEN "estado_leg_tx" = 'INACTIVO'::"EstadoEnlace"  OR "estado_leg_rx" = 'INACTIVO'::"EstadoEnlace"  THEN 'INACTIVO'::"EstadoEnlace"
    ELSE 'ACTIVO'::"EstadoEnlace" END);

-- 4. Foreign keys (ON DELETE RESTRICT: no permitir borrar una instancia referenciada
--    por un enlace sin antes limpiar la referencia; ON UPDATE CASCADE alineado con
--    el patrón existente de Prisma)
ALTER TABLE "enlace_internodo" ADD CONSTRAINT "enlace_instancia_emisora_fk"
  FOREIGN KEY ("id_instancia_emisora_fk")
  REFERENCES "instancia_dispositivo"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "enlace_internodo" ADD CONSTRAINT "enlace_instancia_receptora_fk"
  FOREIGN KEY ("id_instancia_receptora_fk")
  REFERENCES "instancia_dispositivo"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;