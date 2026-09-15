-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMINISTRADOR', 'TECNICO_CAMPO');

-- CreateEnum
CREATE TYPE "EstadoUsuario" AS ENUM ('ACTIVO', 'INACTIVO');

-- CreateEnum
CREATE TYPE "EstadoOperativo" AS ENUM ('OPERATIVO', 'MANTENIMIENTO', 'FALLA');

-- CreateEnum
CREATE TYPE "ClasificacionDispositivo" AS ENUM ('ENERGIA', 'RED_ACTIVA', 'RADIO_RF', 'CABLEADO_PASIVO', 'PROTECCION', 'INFRAESTRUCTURA');

-- CreateEnum
CREATE TYPE "TipoDispositivo" AS ENUM ('SWITCH', 'ROUTER', 'ANTENA', 'RADIO_ENLACE', 'UPS', 'FUENTE', 'BATERIA', 'CABLE', 'CONECTOR', 'PATCH_PANEL', 'TORRE', 'RACK', 'CCTV', 'REGULADOR', 'OTRO');

-- CreateEnum
CREATE TYPE "EstadoInstancia" AS ENUM ('OPERATIVO', 'MANTENIMIENTO', 'FALLA', 'RETIRADO');

-- CreateEnum
CREATE TYPE "TipoMedio" AS ENUM ('RADIOENLACE_RF', 'FIBRA_OPTICA');

-- CreateEnum
CREATE TYPE "EstadoEnlace" AS ENUM ('ACTIVO', 'INACTIVO', 'DEGRADADO', 'CAIDO');

-- CreateEnum
CREATE TYPE "ProtocoloConexion" AS ENUM ('STP', 'RSTP', 'MSTP', 'LACP');

-- CreateEnum
CREATE TYPE "TipoCable" AS ENUM ('UTP_CAT5E', 'UTP_CAT6', 'FIBRA_MONOMODO', 'FIBRA_MULTIMODO', 'COAXIAL');

-- CreateEnum
CREATE TYPE "TipoReporte" AS ENUM ('FALLO', 'VISITA', 'REPARACION', 'MANTENIMIENTO');

-- CreateEnum
CREATE TYPE "EstadoReporte" AS ENUM ('EN_REVISION', 'PENDIENTE', 'VALIDADA', 'RECHAZADA', 'TERMINADA');

-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('MANUAL', 'DIAGRAMA', 'FOTO', 'CERTIFICADO', 'OTRO');

-- CreateTable
CREATE TABLE "rol" (
    "id" UUID NOT NULL,
    "nombre" "Role" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "rol_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuario" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "id_rol_fk" UUID NOT NULL,
    "estado" "EstadoUsuario" NOT NULL DEFAULT 'ACTIVO',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nodo" (
    "id" UUID NOT NULL,
    "nombre_nodo" TEXT NOT NULL,
    "latitud" DECIMAL(10,8) NOT NULL,
    "longitud" DECIMAL(11,8) NOT NULL,
    "direccion_fisica" TEXT,
    "direccion_ip" TEXT,
    "mac_address" TEXT,
    "potencia_dbm" DECIMAL(5,2),
    "frecuencia_ghz" DECIMAL(4,2),
    "estado_operativo" "EstadoOperativo" NOT NULL DEFAULT 'OPERATIVO',
    "altura_m" DECIMAL(5,1),
    "acceso_fisico" TEXT,
    "responsable" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "nodo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogo_dispositivo" (
    "id" UUID NOT NULL,
    "nombre_modelo" TEXT NOT NULL,
    "marca" TEXT,
    "modelo" TEXT,
    "tipo_dispositivo" "TipoDispositivo" NOT NULL,
    "clasificacion" "ClasificacionDispositivo" NOT NULL,
    "caracteristicas" JSONB,
    "descripcion" TEXT,
    "imagenes" JSONB,
    "alimentacion_electrica" TEXT,
    "url_manual_pdf" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "catalogo_dispositivo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instancia_dispositivo" (
    "id" UUID NOT NULL,
    "id_nodo_fk" UUID NOT NULL,
    "id_catalogo_fk" UUID NOT NULL,
    "numero_serie" TEXT,
    "ubicacion_sitio" TEXT,
    "posicion_x" INTEGER,
    "posicion_y" INTEGER,
    "ip_gestion" TEXT,
    "fecha_instalacion" DATE,
    "estado_instancia" "EstadoInstancia" NOT NULL DEFAULT 'OPERATIVO',
    "configuracion" JSONB,
    "notas" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "instancia_dispositivo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enlace_internodo" (
    "id" UUID NOT NULL,
    "id_nodo_origen_fk" UUID NOT NULL,
    "id_nodo_destino_fk" UUID NOT NULL,
    "equipo_emisor" TEXT,
    "equipo_receptor" TEXT,
    "tipo_medio" "TipoMedio" NOT NULL,
    "estado_enlace" "EstadoEnlace" NOT NULL DEFAULT 'ACTIVO',
    "distancia_km" DECIMAL(7,2),
    "ganancia_tx_db" DECIMAL(5,2),
    "ganancia_rx_db" DECIMAL(5,2),
    "perdida_db" DECIMAL(5,2),
    "frecuencia_ghz" DECIMAL(4,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "enlace_internodo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conexion_interna" (
    "id" UUID NOT NULL,
    "id_instancia_origen_fk" UUID NOT NULL,
    "puerto_origen" TEXT NOT NULL,
    "id_instancia_destino_fk" UUID NOT NULL,
    "puerto_destino" TEXT NOT NULL,
    "protocolo" "ProtocoloConexion",
    "tipo_cable" "TipoCable",
    "color_cable" TEXT,
    "etiqueta" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "conexion_interna_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reporte" (
    "id" UUID NOT NULL,
    "id_nodo_fk" UUID,
    "id_enlace_fk" UUID,
    "tipo_reporte" "TipoReporte" NOT NULL,
    "asunto" TEXT NOT NULL,
    "clasificacion_dispositivo" TEXT,
    "observaciones" TEXT,
    "id_tecnico_fk" UUID,
    "id_usuario_fk" UUID,
    "fecha_atencion" DATE,
    "hora_atencion" TIME,
    "estado_reporte" "EstadoReporte" NOT NULL DEFAULT 'EN_REVISION',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "reporte_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documento" (
    "id" UUID NOT NULL,
    "id_nodo_fk" UUID,
    "subido_por_fk" UUID,
    "nombre_archivo" TEXT NOT NULL,
    "tipo_documento" "TipoDocumento" NOT NULL,
    "url_archivo" TEXT NOT NULL,
    "fecha_subida" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rol_nombre_key" ON "rol"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "usuario"("email");

-- AddForeignKey
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_id_rol_fk_fkey" FOREIGN KEY ("id_rol_fk") REFERENCES "rol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instancia_dispositivo" ADD CONSTRAINT "instancia_dispositivo_id_nodo_fk_fkey" FOREIGN KEY ("id_nodo_fk") REFERENCES "nodo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instancia_dispositivo" ADD CONSTRAINT "instancia_dispositivo_id_catalogo_fk_fkey" FOREIGN KEY ("id_catalogo_fk") REFERENCES "catalogo_dispositivo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enlace_internodo" ADD CONSTRAINT "enlace_internodo_id_nodo_origen_fk_fkey" FOREIGN KEY ("id_nodo_origen_fk") REFERENCES "nodo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enlace_internodo" ADD CONSTRAINT "enlace_internodo_id_nodo_destino_fk_fkey" FOREIGN KEY ("id_nodo_destino_fk") REFERENCES "nodo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conexion_interna" ADD CONSTRAINT "conexion_interna_id_instancia_origen_fk_fkey" FOREIGN KEY ("id_instancia_origen_fk") REFERENCES "instancia_dispositivo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conexion_interna" ADD CONSTRAINT "conexion_interna_id_instancia_destino_fk_fkey" FOREIGN KEY ("id_instancia_destino_fk") REFERENCES "instancia_dispositivo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reporte" ADD CONSTRAINT "reporte_id_nodo_fk_fkey" FOREIGN KEY ("id_nodo_fk") REFERENCES "nodo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reporte" ADD CONSTRAINT "reporte_id_enlace_fk_fkey" FOREIGN KEY ("id_enlace_fk") REFERENCES "enlace_internodo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reporte" ADD CONSTRAINT "reporte_id_tecnico_fk_fkey" FOREIGN KEY ("id_tecnico_fk") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reporte" ADD CONSTRAINT "reporte_id_usuario_fk_fkey" FOREIGN KEY ("id_usuario_fk") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento" ADD CONSTRAINT "documento_id_nodo_fk_fkey" FOREIGN KEY ("id_nodo_fk") REFERENCES "nodo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento" ADD CONSTRAINT "documento_subido_por_fk_fkey" FOREIGN KEY ("subido_por_fk") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- COMPUZELLS: PostGIS (columna geoespacial generada desde lat/lng)
CREATE EXTENSION IF NOT EXISTS postgis;
ALTER TABLE "nodo" ADD COLUMN IF NOT EXISTS "geom" geometry(Point,4326)
  GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("longitud"::float8, "latitud"::float8), 4326)) STORED;
CREATE INDEX IF NOT EXISTS "idx_nodo_geom" ON "nodo" USING GIST ("geom");
