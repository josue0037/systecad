-- Avisos (reportes y observaciones) de nodos compartidos, con sus fotos.
CREATE TABLE "aviso_nodo" (
    "id" UUID NOT NULL,
    "nodo_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "motivo" TEXT,
    "objetivo_tipo" TEXT,
    "objetivo_id" TEXT,
    "objetivo_nombre" TEXT,
    "texto" TEXT NOT NULL,
    "autor_correo" TEXT NOT NULL,
    "autor_nombre" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "descartado" TIMESTAMP(3),
    "descartado_por" TEXT,
    "descartado_nombre" TEXT,
    CONSTRAINT "aviso_nodo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "aviso_nodo_tipo_check" CHECK ("tipo" IN ('reporte', 'observacion')),
    CONSTRAINT "aviso_nodo_motivo_check" CHECK ("motivo" IS NULL OR "motivo" IN ('roto', 'fuera-de-lugar', 'distinto-a-foto', 'otro')),
    CONSTRAINT "aviso_nodo_objetivo_check" CHECK ("objetivo_tipo" IS NULL OR "objetivo_tipo" IN ('equipo', 'contenedor', 'edificio', 'cable')),
    CONSTRAINT "aviso_nodo_nodo_id_fkey" FOREIGN KEY ("nodo_id") REFERENCES "nodo_compartido"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "aviso_nodo_nodo_id_descartado_idx" ON "aviso_nodo"("nodo_id", "descartado");

CREATE TABLE "foto_beta" (
    "id" UUID NOT NULL,
    "aviso_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "datos" BYTEA NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "foto_beta_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "foto_beta_mime_check" CHECK ("mime" IN ('image/jpeg', 'image/png', 'image/webp')),
    CONSTRAINT "foto_beta_aviso_id_fkey" FOREIGN KEY ("aviso_id") REFERENCES "aviso_nodo"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "foto_beta_aviso_id_idx" ON "foto_beta"("aviso_id");
