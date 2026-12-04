import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { personas, credencialesPersona } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import { exigirAdminOKardex, verificarCsrf, errorInterno, leerSesionVigente } from "@/lib/guards";
import { registrarAuditoria } from "@/lib/auditoria";
import { personaImportacionSchema, primerErrorZod } from "@/lib/validaciones";
import { leerCsv } from "@/lib/csv";
import { invalidarCacheDashboard } from "@/lib/cacheDashboard";
import { hashPasswordAsync } from "@/lib/password";
import { eliminarPersonasConArchivos } from "@/lib/personasBorrado";
import {
  aMayusculasLimpias,
  camposFaltantesPersona,
  normalizarGenero,
  normalizarModalidad,
  normalizarTipo,
} from "@/lib/normalizacion";
import { dividirNombreLegado, nombreCompleto } from "@/lib/nombrePersona";

export const dynamic = "force-dynamic";

const MAPA: Record<string, string> = {
  tipo: "tipo",
  ap_paterno: "apPaterno",
  ap_materno: "apMaterno",
  nombre: "nombre",
  // Columna antigua de nombre completo: se acepta para no romper archivos viejos y se divide con dividirNombreLegado.
  // Se mapea temporalmente a nombre completo para que el validador no rompa, y luego se separa.
  nombres_apellidosLegado: "nombresApellidosLegado",
  cedula_identidad: "cedulaIdentidad",
  genero: "genero",
  anio_egreso: "anioEgreso",
  anio_titulacion: "anioTitulacion",
  modalidad_titulacion: "modalidadTitulacion",
  area_especializacion: "areaEspecializacion",
  planea_titularse: "planeaTitularse",
  inicio_proceso_titulacion: "inicioProcesoTitulacion",
  motivo_no_titulacion: "motivoNoTitulacion",
  correo_electronico: "correoElectronico",
  telefono: "telefono",
  redes_sociales: "redesSociales",
  ciudad_region_trabajo: "ciudadRegionTrabajo",
  estado_laboral: "estadoLaboral",
  sector_trabajo: "sectorTrabajo",
  sector_trabajo_otro: "sectorTrabajoOtro",
  ocupacion_cargo: "ocupacionCargo",
  trabaja_en_estadistica: "trabajaEnEstadistica",
  tiempo_egreso_titulacion_meses: "tiempoEgresoTitulacionMeses",
  tiempo_insercion_laboral_meses: "tiempoInsercionLaboralMeses",
  observaciones: "observaciones",
};
