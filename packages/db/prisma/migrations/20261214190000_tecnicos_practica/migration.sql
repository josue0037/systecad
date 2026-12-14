-- La beta deja la hoja de Google: la lista de técnicos (quién entra, su nombre,
-- si valida y qué términos aceptó) y el lienzo común de Práctica con sus fotos
-- pasan a la base del servidor. Los técnicos se dan de alta con
-- deploy/servidor/tecnicos.sh.
CREATE TABLE "tecnico_beta" (
    "correo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "validador" BOOLEAN NOT NULL DEFAULT false,
    "terminos" TEXT,
    "terminos_fecha" TIMESTAMP(3),
    "alta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tecnico_beta_pkey" PRIMARY KEY ("correo"),
    CONSTRAINT "tecnico_beta_correo_minusculas" CHECK ("correo" = lower(btrim("correo")) AND "correo" LIKE '%_@_%'),
    CONSTRAINT "tecnico_beta_nombre" CHECK (length(btrim("nombre")) BETWEEN 1 AND 120)
);

CREATE TABLE "topologia_practica" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "revision" INTEGER NOT NULL,
    "datos" TEXT NOT NULL,
    "autor_correo" TEXT NOT NULL,
    "autor_nombre" TEXT NOT NULL,
    "actualizado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "topologia_practica_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "topologia_practica_una" CHECK ("id" = 1)
);

CREATE TABLE "foto_practica" (
    "id" UUID NOT NULL,
    "correo" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "datos" BYTEA NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "foto_practica_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "foto_practica_fecha_idx" ON "foto_practica"("fecha");
