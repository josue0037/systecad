-- Un validador archiva un nodo compartido (p. ej. uno repetido): deja de salir
-- en la lista de todos, sin perder versiones, reportes ni solicitudes.
ALTER TABLE "nodo_compartido" ADD COLUMN "archivado" TIMESTAMP(3);
ALTER TABLE "nodo_compartido" ADD COLUMN "archivado_por" TEXT;
ALTER TABLE "nodo_compartido" ADD COLUMN "archivado_nombre" TEXT;
ALTER TABLE "nodo_compartido" ADD COLUMN "motivo_archivo" TEXT;
