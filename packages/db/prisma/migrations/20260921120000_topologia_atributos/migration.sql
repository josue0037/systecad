-- Atributos del diagrama: edificios, contenedores, instancias y conexiones.
ALTER TYPE "ProtocoloConexion" ADD VALUE IF NOT EXISTS 'OTRO';
ALTER TYPE "TipoCable" ADD VALUE IF NOT EXISTS 'ENERGIA';
ALTER TYPE "TipoCable" ADD VALUE IF NOT EXISTS 'OTRO';

ALTER TABLE "nodo"
  ADD COLUMN IF NOT EXISTS "indicaciones" TEXT,
  ADD COLUMN IF NOT EXISTS "imagenes" JSONB;

ALTER TABLE "instancia_dispositivo"
  ADD COLUMN IF NOT EXISTS "nombre" TEXT,
  ADD COLUMN IF NOT EXISTS "numero_inventario" TEXT,
  ADD COLUMN IF NOT EXISTS "tipo_personalizado" TEXT,
  ADD COLUMN IF NOT EXISTS "imagenes" JSONB;

ALTER TABLE "conexion_interna"
  ADD COLUMN IF NOT EXISTS "nombre" TEXT,
  ADD COLUMN IF NOT EXISTS "protocolo_personalizado" TEXT,
  ADD COLUMN IF NOT EXISTS "tipo_cable_personalizado" TEXT;

ALTER TABLE "clasificacion"
  ADD COLUMN IF NOT EXISTS "icono_svg" TEXT NOT NULL DEFAULT 'network';
