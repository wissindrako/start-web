-- Calendar days with access after a contract ends, and who changed them
-- AlterTable
ALTER TABLE "configuracion"."access_settings" ADD COLUMN "contractGraceDays" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "configuracion"."contract_grace_change" (
    "id" UUID NOT NULL,
    "from_days" INTEGER NOT NULL,
    "to_days" INTEGER NOT NULL,
    "changed_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_grace_change_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "configuracion"."contract_grace_change" ADD CONSTRAINT "contract_grace_change_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "identidad"."user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
