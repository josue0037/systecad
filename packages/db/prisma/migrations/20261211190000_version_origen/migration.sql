-- De dónde salió cada versión de un nodo compartido: la primera, una propuesta
-- aprobada, un cambio directo de un validador o la restauración de otra versión.
ALTER TABLE "version_nodo" ADD COLUMN "origen" TEXT NOT NULL DEFAULT 'propuesta';
ALTER TABLE "version_nodo" ADD COLUMN "restaura_de" INTEGER;
UPDATE "version_nodo" SET "origen" = 'inicial' WHERE "numero" = 1;
ALTER TABLE "version_nodo" ADD CONSTRAINT "version_nodo_origen_check" CHECK ("origen" IN ('inicial', 'propuesta', 'directo', 'restauracion'));
