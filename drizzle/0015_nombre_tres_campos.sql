-- 0015_nombre_tres_campos
-- Separa `personas.nombres_apellidos` en `ap_paterno`, `ap_materno` y `nombre`.
--
-- Orden real verificado en la base (y en scripts/seed.ts): NOMBRES + PATERNO + MATERNO.
-- El reparto posicional de abajo usa ese orden. Drizzle ejecuta esta migración dentro de
-- una transacción; por eso no se abre otra explícita aquí.
--
-- Idempotente: se puede volver a ejecutar sin duplicar el respaldo ni romper columnas.

-- ── 3.1 Respaldo del nombre original ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS personas_nombre_backup_0015 (
  id integer PRIMARY KEY,
  nombre_original text NOT NULL
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'personas' AND column_name = 'nombres_apellidos'
  ) THEN
    INSERT INTO personas_nombre_backup_0015 (id, nombre_original)
    SELECT id, nombres_apellidos FROM personas
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;

-- ── 3.2 Nuevas columnas ─────────────────────────────────────────────────────────
ALTER TABLE personas ADD COLUMN IF NOT EXISTS ap_paterno text NOT NULL DEFAULT '';
ALTER TABLE personas ADD COLUMN IF NOT EXISTS ap_materno text NOT NULL DEFAULT '';
ALTER TABLE personas ADD COLUMN IF NOT EXISTS nombre text NOT NULL DEFAULT '';

-- ── 3.3 Backfill por tokens (NOMBRES + APELLIDOS) ───────────────────────────────
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'personas' AND column_name = 'nombres_apellidos'
  ) THEN
    -- Caso conocido de la semilla: CI 6677881 fue cargada con el orden invertido
    -- (apellidos + nombres). Se normaliza antes del reparto posicional para no
    -- dejarla partida al revés. Solo aplica si el texto coincide exactamente.
    UPDATE personas
    SET nombres_apellidos = 'CRISTIAN ÁNGEL ÑUÑEZ VARGAS'
    WHERE cedula_identidad = '6677881'
      AND upper(btrim(regexp_replace(nombres_apellidos, '\s+', ' ', 'g'))) = 'ÑUÑEZ VARGAS CRISTIAN ÁNGEL';

    UPDATE personas p
    SET ap_paterno = upper(
          CASE
            WHEN x.n = 1 THEN x.tk[1]
            WHEN x.n = 2 THEN x.tk[2]
            WHEN x.n = 3 THEN x.tk[2]
            ELSE x.tk[x.n - 1]
          END
        ),
        ap_materno = upper(
          CASE
            WHEN x.n <= 2 THEN ''
            WHEN x.n = 3 THEN x.tk[3]
            ELSE x.tk[x.n]
          END
        ),
        nombre = upper(
          CASE
            WHEN x.n <= 3 THEN x.tk[1]
            ELSE array_to_string(x.tk[1:x.n - 2], ' ')
          END
        )
    FROM (
      SELECT
        id,
        string_to_array(btrim(regexp_replace(nombres_apellidos, '\s+', ' ', 'g')), ' ') AS tk,
        cardinality(string_to_array(btrim(regexp_replace(nombres_apellidos, '\s+', ' ', 'g')), ' ')) AS n
      FROM personas
      WHERE btrim(nombres_apellidos) <> ''
    ) x
    WHERE p.id = x.id
      AND p.ap_paterno = ''
      AND p.ap_materno = ''
      AND p.nombre = '';
  END IF;
END $$;

-- Normalización de lo ya existente (MAYÚSCULAS, sin espacios dobles ni extremos).
UPDATE personas
SET ap_paterno = regexp_replace(upper(btrim(ap_paterno)), '\s+', ' ', 'g'),
    ap_materno = regexp_replace(upper(btrim(ap_materno)), '\s+', ' ', 'g'),
    nombre     = regexp_replace(upper(btrim(nombre)), '\s+', ' ', 'g');

-- ── 3.1 (fin) Se elimina la columna antigua; el respaldo queda en la tabla de arriba ─
ALTER TABLE personas DROP COLUMN IF EXISTS nombres_apellidos;

-- ── 3.4 Nombre completo calculado e índices ─────────────────────────────────────
-- Columna generada para ordenar/buscar sin repetir la concatenación en cada consulta.
ALTER TABLE personas ADD COLUMN IF NOT EXISTS nombre_completo text
GENERATED ALWAYS AS (
  btrim(regexp_replace(
    btrim(coalesce(ap_paterno, '')) || ' ' ||
    btrim(coalesce(ap_materno, '')) || ' ' ||
    btrim(coalesce(nombre, '')),
    '\s+', ' ', 'g'
  ))
) STORED;

CREATE INDEX IF NOT EXISTS idx_personas_nombre_completo
  ON personas USING btree (nombre_completo);

CREATE INDEX IF NOT EXISTS idx_personas_apellidos_nombre
  ON personas USING btree (ap_paterno, ap_materno, nombre);

-- ── Disparador de normalización: cubre las tres columnas nuevas ──────────────────
CREATE OR REPLACE FUNCTION normalizar_textos_formularios() RETURNS trigger AS $$
BEGIN
  IF TG_TABLE_NAME = 'personas' THEN
    NEW.ap_paterno := regexp_replace(upper(btrim(coalesce(NEW.ap_paterno, ''))), '\s+', ' ', 'g');
    NEW.ap_materno := regexp_replace(upper(btrim(coalesce(NEW.ap_materno, ''))), '\s+', ' ', 'g');
    NEW.nombre := regexp_replace(upper(btrim(coalesce(NEW.nombre, ''))), '\s+', ' ', 'g');
    NEW.area_especializacion := nullif(upper(btrim(NEW.area_especializacion)), '');
    NEW.ciudad_region_trabajo := nullif(upper(btrim(NEW.ciudad_region_trabajo)), '');
    NEW.sector_trabajo_otro := nullif(upper(btrim(NEW.sector_trabajo_otro)), '');
    NEW.ocupacion_cargo := nullif(upper(btrim(NEW.ocupacion_cargo)), '');
    NEW.observaciones := nullif(upper(btrim(NEW.observaciones)), '');
    NEW.nivelestudio := nullif(upper(btrim(NEW.nivelestudio)), '');
    NEW.ultimocurso := nullif(upper(btrim(NEW.ultimocurso)), '');
    NEW.correo_electronico := nullif(lower(btrim(NEW.correo_electronico)), '');
    NEW.redes_sociales := nullif(btrim(NEW.redes_sociales), '');
  ELSIF TG_TABLE_NAME = 'usuarios' THEN
    NEW.nombre := upper(btrim(NEW.nombre));
    NEW.correo := lower(btrim(NEW.correo));
  ELSIF TG_TABLE_NAME = 'carreras' THEN
    NEW.carrera := nullif(upper(btrim(NEW.carrera)), '');
    NEW.universidad := nullif(upper(btrim(NEW.universidad)), '');
    NEW.facultad := nullif(upper(btrim(NEW.facultad)), '');
    NEW.grados := nullif(upper(btrim(NEW.grados)), '');
  ELSIF TG_TABLE_NAME IN ('solicitudtitulado', 'solicitudtitulado_historial') THEN
    NEW.nombre := nullif(upper(btrim(NEW.nombre)), '');
    NEW.detalle := nullif(upper(btrim(NEW.detalle)), '');
  ELSIF TG_TABLE_NAME = 'noticias_cursos' THEN
    NEW.titulo := upper(btrim(NEW.titulo));
    NEW.cuerpo := upper(btrim(NEW.cuerpo));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ── 3.5 Restricciones CHECK (NOT VALID + VALIDATE si no hay violaciones) ────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'personas_ap_paterno_una_palabra' AND conrelid = 'personas'::regclass
  ) THEN
    ALTER TABLE personas ADD CONSTRAINT personas_ap_paterno_una_palabra
      CHECK (ap_paterno = btrim(ap_paterno) AND ap_paterno !~ '\s') NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'personas_ap_materno_una_palabra' AND conrelid = 'personas'::regclass
  ) THEN
    ALTER TABLE personas ADD CONSTRAINT personas_ap_materno_una_palabra
      CHECK (ap_materno = btrim(ap_materno) AND ap_materno !~ '\s') NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'personas_nombre_max_cinco_palabras' AND conrelid = 'personas'::regclass
  ) THEN
    ALTER TABLE personas ADD CONSTRAINT personas_nombre_max_cinco_palabras
      CHECK (
        nombre = btrim(nombre)
        AND nombre !~ '\s{2,}'
        AND (nombre = '' OR cardinality(string_to_array(nombre, ' ')) <= 5)
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'personas_al_menos_un_nombre' AND conrelid = 'personas'::regclass
  ) THEN
    ALTER TABLE personas ADD CONSTRAINT personas_al_menos_un_nombre
      CHECK (NOT (ap_paterno = '' AND ap_materno = '' AND nombre = '')) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM personas WHERE ap_paterno ~ '\s' OR ap_paterno <> btrim(ap_paterno)
  ) THEN
    ALTER TABLE personas VALIDATE CONSTRAINT personas_ap_paterno_una_palabra;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM personas WHERE ap_materno ~ '\s' OR ap_materno <> btrim(ap_materno)
  ) THEN
    ALTER TABLE personas VALIDATE CONSTRAINT personas_ap_materno_una_palabra;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM personas
    WHERE nombre <> btrim(nombre)
       OR nombre ~ '\s{2,}'
       OR (nombre <> '' AND cardinality(string_to_array(nombre, ' ')) > 5)
  ) THEN
    ALTER TABLE personas VALIDATE CONSTRAINT personas_nombre_max_cinco_palabras;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM personas WHERE ap_paterno = '' AND ap_materno = '' AND nombre = ''
  ) THEN
    ALTER TABLE personas VALIDATE CONSTRAINT personas_al_menos_un_nombre;
  END IF;
END $$;
