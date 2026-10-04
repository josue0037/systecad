-- La ficha se agrega sin eliminar las columnas de texto del catálogo actual.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'TECNICO_EXPERTO';

CREATE TYPE "EstadoFicha" AS ENUM ('BORRADOR', 'EN_REVISION', 'VALIDADA');

ALTER TABLE "modelo_catalogo_general"
  ADD COLUMN "slug" TEXT,
  ADD COLUMN "especificaciones" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "fuente" TEXT,
  ADD COLUMN "mvp" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "ficha" JSONB,
  ADD COLUMN "ficha_estado" "EstadoFicha" NOT NULL DEFAULT 'BORRADOR',
  ADD COLUMN "ficha_version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "ficha_editada_por_id" UUID,
  ADD COLUMN "validado_por_id" UUID,
  ADD COLUMN "validado_en" TIMESTAMP(3),
  ADD COLUMN "motivo_rechazo" TEXT;

CREATE UNIQUE INDEX "modelo_catalogo_general_slug_key" ON "modelo_catalogo_general"("slug");
