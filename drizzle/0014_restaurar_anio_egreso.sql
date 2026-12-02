ALTER TABLE "personas" ADD COLUMN IF NOT EXISTS "anio_egreso" integer;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_personas_anio_egreso" ON "personas" ("anio_egreso");