-- Columnas ya usadas por Prisma para conservar los borrados de topología.
-- Los registros existentes permanecen activos (NULL); no se elimina información.
BEGIN;
ALTER TABLE "edificio_topologia" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "contenedor_topologia" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "dispositivo_topologia" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "conexion_topologia" ADD COLUMN "deleted_at" TIMESTAMP(3);
COMMIT;
