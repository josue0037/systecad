-- Propuestas de cambio a un nodo compartido; sus fotos van en foto_beta.
CREATE TABLE "propuesta_nodo" (
    "id" UUID NOT NULL,
    "nodo_id" UUID NOT NULL,
    "base" INTEGER NOT NULL,
    "datos" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "resumen" TEXT NOT NULL,
    "autor_correo" TEXT NOT NULL,
    "autor_nombre" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "revisado_por" TEXT,
    "revisado_nombre" TEXT,
    "revisado" TIMESTAMP(3),
    "motivo" TEXT,
    "version_creada" INTEGER,
    CONSTRAINT "propuesta_nodo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "propuesta_nodo_estado_check" CHECK ("estado" IN ('pendiente', 'aprobada', 'rechazada', 'retirada')),
    CONSTRAINT "propuesta_nodo_nodo_id_fkey" FOREIGN KEY ("nodo_id") REFERENCES "nodo_compartido"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "propuesta_nodo_nodo_id_estado_idx" ON "propuesta_nodo"("nodo_id", "estado");

ALTER TABLE "foto_beta" ALTER COLUMN "aviso_id" DROP NOT NULL;
ALTER TABLE "foto_beta" ADD COLUMN "propuesta_id" UUID;
ALTER TABLE "foto_beta" ADD CONSTRAINT "foto_beta_propuesta_id_fkey" FOREIGN KEY ("propuesta_id") REFERENCES "propuesta_nodo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "foto_beta" ADD CONSTRAINT "foto_beta_duenio_check" CHECK (("aviso_id" IS NULL) <> ("propuesta_id" IS NULL));
CREATE INDEX "foto_beta_propuesta_id_idx" ON "foto_beta"("propuesta_id");
