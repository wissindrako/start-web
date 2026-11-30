-- Roles by post (worked out from the current posts, never stored on the user)
-- and the log of the roles given or taken away by hand
-- CreateEnum
CREATE TYPE "acceso"."AccionRol" AS ENUM ('ASIGNAR', 'QUITAR');

-- CreateTable
CREATE TABLE "acceso"."regla_rol" (
    "id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "denominacion" TEXT,
    "dependencia_codigo" TEXT,
    "vigente_desde" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vigente_hasta" DATE,
    "observaciones" TEXT,
    "registrado_por_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "regla_rol_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "acceso"."historial_rol" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID,
    "rol" TEXT NOT NULL,
    "accion" "acceso"."AccionRol" NOT NULL,
    "origen" TEXT NOT NULL,
    "registrado_por_id" UUID,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historial_rol_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "regla_rol_role_id_idx" ON "acceso"."regla_rol"("role_id");

-- CreateIndex
CREATE INDEX "historial_rol_user_id_idx" ON "acceso"."historial_rol"("user_id");

-- AddForeignKey
ALTER TABLE "acceso"."regla_rol" ADD CONSTRAINT "regla_rol_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "acceso"."role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acceso"."regla_rol" ADD CONSTRAINT "regla_rol_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "identidad"."user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acceso"."historial_rol" ADD CONSTRAINT "historial_rol_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identidad"."user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acceso"."historial_rol" ADD CONSTRAINT "historial_rol_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "acceso"."role"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acceso"."historial_rol" ADD CONSTRAINT "historial_rol_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "identidad"."user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

