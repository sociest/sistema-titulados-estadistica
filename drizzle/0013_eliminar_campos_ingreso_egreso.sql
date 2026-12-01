DROP INDEX IF EXISTS "idx_personas_anio_egreso";
--> statement-breakpoint
ALTER TABLE "personas" DROP COLUMN IF EXISTS "semestre_ingreso";
--> statement-breakpoint
ALTER TABLE "personas" DROP COLUMN IF EXISTS "semestre_egreso";
--> statement-breakpoint
ALTER TABLE "personas" DROP COLUMN IF EXISTS "anio_egreso";
