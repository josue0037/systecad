-- Feedback y validaciones de la beta web, guardados en el servidor propio.
CREATE TABLE "feedback_beta" (
    "id" SERIAL NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nombre" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "ficha" TEXT,
    "texto" TEXT NOT NULL,
    "pantalla" TEXT,
    "dispositivo" TEXT,
    "version" TEXT NOT NULL,
    "topologia" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'nuevo',
    CONSTRAINT "feedback_beta_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "feedback_beta_correo_fecha_idx" ON "feedback_beta"("correo", "fecha");

CREATE TABLE "validacion_beta" (
    "id" SERIAL NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nombre" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "ficha" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "motivo" TEXT,
    "version" TEXT NOT NULL,
    "estado_pr" TEXT NOT NULL DEFAULT 'pendiente',
    "pr" TEXT,
    CONSTRAINT "validacion_beta_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "validacion_beta_decision_check" CHECK ("decision" IN ('VALIDAR', 'RECHAZAR')),
    CONSTRAINT "validacion_beta_estado_pr_check" CHECK ("estado_pr" IN ('pendiente', 'en PR'))
);
CREATE INDEX "validacion_beta_correo_fecha_idx" ON "validacion_beta"("correo", "fecha");
CREATE INDEX "validacion_beta_estado_pr_idx" ON "validacion_beta"("estado_pr");
