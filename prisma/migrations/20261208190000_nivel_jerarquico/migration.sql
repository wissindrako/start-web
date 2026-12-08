-- Hierarchical level of each dependency (directive, support to the MAE,
-- control, executive administrative or substantive). Null: inherits its
-- parent's, so an area takes its unit's unless it has its own.
CREATE TYPE "organizacion"."NivelJerarquico" AS ENUM ('DIRECTIVO', 'APOYO', 'CONTROL', 'EJECUTIVO_ADMINISTRATIVO', 'EJECUTIVO_SUSTANTIVO');

ALTER TABLE "organizacion"."dependencia" ADD COLUMN "nivel_jerarquico" "organizacion"."NivelJerarquico";
