-- Nodos compartidos: versión oficial por nodo e historial de versiones.
CREATE TABLE "nodo_compartido" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "version_actual" INTEGER NOT NULL DEFAULT 1,
    "visibilidad" TEXT NOT NULL DEFAULT 'todos',
    "creado_por" TEXT NOT NULL,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "nodo_compartido_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "nodo_compartido_visibilidad_check" CHECK ("visibilidad" IN ('todos', 'restringido'))
);

CREATE TABLE "version_nodo" (
    "id" SERIAL NOT NULL,
    "nodo_id" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "datos" TEXT NOT NULL,
    "resumen" TEXT NOT NULL,
    "equipos" INTEGER NOT NULL,
    "conexiones" INTEGER NOT NULL,
    "propuesto_por" TEXT NOT NULL,
    "propuesto_nombre" TEXT NOT NULL,
    "aprobado_por" TEXT NOT NULL,
    "aprobado_nombre" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "version_nodo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "version_nodo_nodo_id_fkey" FOREIGN KEY ("nodo_id") REFERENCES "nodo_compartido"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "version_nodo_nodo_id_numero_key" ON "version_nodo"("nodo_id", "numero");

CREATE TABLE "acceso_nodo" (
    "nodo_id" UUID NOT NULL,
    "correo" TEXT NOT NULL,
    CONSTRAINT "acceso_nodo_pkey" PRIMARY KEY ("nodo_id", "correo"),
    CONSTRAINT "acceso_nodo_nodo_id_fkey" FOREIGN KEY ("nodo_id") REFERENCES "nodo_compartido"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
