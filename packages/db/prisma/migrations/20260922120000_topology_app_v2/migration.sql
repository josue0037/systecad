-- Sustituye el agregado de lienzo por la estructura persistente de topology-app.
CREATE TYPE "CategoriaCatalogoTopologia" AS ENUM (
  'TIPO_CONTENEDOR', 'CLASIFICACION', 'TIPO_DISPOSITIVO',
  'CAMPO_CONFIGURACION', 'TIPO_CABLE', 'PROTOCOLO', 'TIPO_PUERTO'
);

CREATE TABLE "diagrama_topologia" (
  "id" TEXT PRIMARY KEY,
  "id_nodo_fk" UUID NOT NULL UNIQUE REFERENCES "nodo"("id") ON DELETE CASCADE,
  "nombre" TEXT NOT NULL,
  "latitud" TEXT,
  "longitud" TEXT,
  "direccion" TEXT,
  "estado_operativo" "EstadoOperativo" NOT NULL DEFAULT 'OPERATIVO',
  "estado_manual" "EstadoOperativo",
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "edificio_topologia" (
  "id" TEXT PRIMARY KEY,
  "id_diagrama_fk" TEXT NOT NULL REFERENCES "diagrama_topologia"("id") ON DELETE CASCADE,
  "nombre" TEXT NOT NULL,
  "ubicacion" TEXT,
  "direccion" TEXT,
  "indicaciones" TEXT,
  "foto" TEXT,
  "posicion_x" INTEGER NOT NULL,
  "posicion_y" INTEGER NOT NULL
);

CREATE TABLE "contenedor_topologia" (
  "id" TEXT PRIMARY KEY,
  "id_diagrama_fk" TEXT NOT NULL REFERENCES "diagrama_topologia"("id") ON DELETE CASCADE,
  "id_edificio_fk" TEXT REFERENCES "edificio_topologia"("id") ON DELETE SET NULL,
  "nombre" TEXT NOT NULL,
  "numero_inventario" TEXT,
  "id_tipo_catalogo" TEXT NOT NULL,
  "observaciones" TEXT,
  "fotos" JSONB NOT NULL DEFAULT '[]',
  "posicion_x" INTEGER NOT NULL,
  "posicion_y" INTEGER NOT NULL
);

CREATE TABLE "modelo_dispositivo_topologia" (
  "id" TEXT PRIMARY KEY,
  "id_diagrama_fk" TEXT NOT NULL REFERENCES "diagrama_topologia"("id") ON DELETE CASCADE,
  "nombre" TEXT NOT NULL,
  "id_clasificacion_catalogo" TEXT NOT NULL,
  "id_tipo_catalogo" TEXT NOT NULL,
  "marca" TEXT,
  "modelo" TEXT,
  "especificaciones_fabrica" JSONB,
  "icono" TEXT,
  "url_manual" TEXT
);

CREATE TABLE "dispositivo_topologia" (
  "id" TEXT PRIMARY KEY,
  "id_diagrama_fk" TEXT NOT NULL REFERENCES "diagrama_topologia"("id") ON DELETE CASCADE,
  "id_modelo_fk" TEXT NOT NULL REFERENCES "modelo_dispositivo_topologia"("id") ON DELETE RESTRICT,
  "id_contenedor_fk" TEXT REFERENCES "contenedor_topologia"("id") ON DELETE SET NULL,
  "id_edificio_fk" TEXT REFERENCES "edificio_topologia"("id") ON DELETE SET NULL,
  "numero_serie" TEXT,
  "ubicacion" TEXT,
  "observaciones" TEXT,
  "notas" TEXT,
  "fotos" JSONB NOT NULL DEFAULT '[]',
  "estado" "EstadoInstancia" NOT NULL DEFAULT 'OPERATIVO',
  "configuracion" JSONB NOT NULL DEFAULT '[]',
  "puertos" JSONB NOT NULL DEFAULT '[]',
  "posicion_x" INTEGER NOT NULL,
  "posicion_y" INTEGER NOT NULL,
  CONSTRAINT "dispositivo_topologia_un_padre" CHECK (NOT ("id_contenedor_fk" IS NOT NULL AND "id_edificio_fk" IS NOT NULL))
);

CREATE TABLE "conexion_topologia" (
  "id" TEXT PRIMARY KEY,
  "id_diagrama_fk" TEXT NOT NULL REFERENCES "diagrama_topologia"("id") ON DELETE CASCADE,
  "nombre" TEXT,
  "id_tipo_cable_catalogo" TEXT NOT NULL,
  "color" TEXT,
  "id_protocolo_catalogo" TEXT,
  "id_dispositivo_origen_fk" TEXT NOT NULL REFERENCES "dispositivo_topologia"("id") ON DELETE CASCADE,
  "puerto_origen" TEXT,
  "id_dispositivo_destino_fk" TEXT NOT NULL REFERENCES "dispositivo_topologia"("id") ON DELETE CASCADE,
  "puerto_destino" TEXT,
  "etiqueta_fisica" TEXT,
  CONSTRAINT "conexion_topologia_extremos_distintos" CHECK ("id_dispositivo_origen_fk" <> "id_dispositivo_destino_fk")
);

CREATE TABLE "catalogo_topologia" (
  "id" TEXT PRIMARY KEY,
  "id_diagrama_fk" TEXT NOT NULL REFERENCES "diagrama_topologia"("id") ON DELETE CASCADE,
  "categoria" "CategoriaCatalogoTopologia" NOT NULL,
  "nombre" TEXT NOT NULL,
  "icono" TEXT,
  "personalizado" BOOLEAN NOT NULL DEFAULT false,
  "id_padre" TEXT
);

CREATE INDEX "edificio_topologia_id_diagrama_fk_idx" ON "edificio_topologia"("id_diagrama_fk");
CREATE INDEX "contenedor_topologia_id_diagrama_fk_idx" ON "contenedor_topologia"("id_diagrama_fk");
CREATE INDEX "contenedor_topologia_id_edificio_fk_idx" ON "contenedor_topologia"("id_edificio_fk");
CREATE INDEX "modelo_dispositivo_topologia_id_diagrama_fk_idx" ON "modelo_dispositivo_topologia"("id_diagrama_fk");
CREATE INDEX "dispositivo_topologia_id_diagrama_fk_idx" ON "dispositivo_topologia"("id_diagrama_fk");
CREATE INDEX "dispositivo_topologia_id_modelo_fk_idx" ON "dispositivo_topologia"("id_modelo_fk");
CREATE INDEX "dispositivo_topologia_id_contenedor_fk_idx" ON "dispositivo_topologia"("id_contenedor_fk");
CREATE INDEX "dispositivo_topologia_id_edificio_fk_idx" ON "dispositivo_topologia"("id_edificio_fk");
CREATE INDEX "conexion_topologia_id_diagrama_fk_idx" ON "conexion_topologia"("id_diagrama_fk");
CREATE INDEX "conexion_topologia_id_dispositivo_origen_fk_idx" ON "conexion_topologia"("id_dispositivo_origen_fk");
CREATE INDEX "conexion_topologia_id_dispositivo_destino_fk_idx" ON "conexion_topologia"("id_dispositivo_destino_fk");
CREATE INDEX "catalogo_topologia_id_diagrama_fk_categoria_idx" ON "catalogo_topologia"("id_diagrama_fk", "categoria");
