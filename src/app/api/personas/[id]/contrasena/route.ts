import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { credencialesPersona, personas } from "@/db/schema";
import { eq } from "drizzle-orm";
import { exigirAdmin, verificarCsrf, errorInterno, leerSesionVigente } from "@/lib/guards";
import { hashPasswordAsync } from "@/lib/password";
import { esPasswordIgualACredencial, passwordSeguraSchema, primerErrorZod } from "@/lib/validaciones";
import { registrarAuditoria } from "@/lib/auditoria";
import { revocarSesionesDePersona } from "@/lib/sesiones";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/personas/[id]/contrasena  (SOLO ADMIN)
 *
 * Cambio forzoso de contraseña para un titulado/egresado por pérdida de clave.
 * No se pide contraseña antigua: solo el administrador puede hacerlo y se
 * revocan las sesiones de la persona afectada.
 *
 * Cuerpo: { password: string, ci?: string, correo?: string }
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const denegado = await exigirAdmin(req);
  if (denegado) return denegado;

  const denegadoCsrf = await verificarCsrf(req);
  if (denegadoCsrf) return denegadoCsrf;

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "id inválido" }, { status: 400 });
  }

  try {
    const sesion = await leerSesionVigente(req);
    if (!sesion) {
      return NextResponse.json({ error: "Debe iniciar sesión" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
    }

    const persona = await db
      .select({ id: personas.id, cedulaIdentidad: personas.cedulaIdentidad, correoElectronico: personas.correoElectronico })
      .from(personas)
      .where(eq(personas.id, id))
      .limit(1);

    if (!persona.length) {
      return NextResponse.json({ error: "Persona no encontrada" }, { status: 404 });
    }

    const p = persona[0]!;
    const ciObjetivo = p.cedulaIdentidad;
    const correoObjetivo = p.correoElectronico ?? "";

    const checkPass = passwordSeguraSchema.safeParse(
      typeof body === "object" && body !== null && typeof (body as any).password === "string"
        ? (body as any).password
        : ""
    );
    if (!checkPass.success) {
      return NextResponse.json(
        { error: checkPass.error.issues[0]?.message ?? "Contraseña inválida" },
        { status: 400 }
      );
    }

    if (esPasswordIgualACredencial(checkPass.data, ciObjetivo, correoObjetivo)) {
      return NextResponse.json(
        { error: "Por seguridad, la contraseña no puede ser igual al CI ni al correo" },
        { status: 400 }
      );
    }

    const passwordHash = await hashPasswordAsync(checkPass.data);

    const cred = await db
      .select({ idPersona: credencialesPersona.idPersona })
      .from(credencialesPersona)
      .where(eq(credencialesPersona.idPersona, id))
      .limit(1);

    if (cred.length) {
      await db
        .update(credencialesPersona)
        .set({ passwordHash, actualizadoEn: new Date() })
        .where(eq(credencialesPersona.idPersona, id));
    } else {
      await db.insert(credencialesPersona).values({
        idPersona: id,
        passwordHash,
      });
    }

    // Revocar sesiones abiertas de la persona para forzar nuevo ingreso
    await revocarSesionesDePersona(id, "Cambio forzoso de contraseña por administración");

    await registrarAuditoria({
      accion: "editar",
      entidad: "personas",
      entidadId: id,
      idUsuario: sesion.sub,
      detalles: `Contraseña forzosa cambiada para persona ${id} (${p.cedulaIdentidad})`,
      req,
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorInterno(e, "api/personas/[id]/contrasena PATCH");
  }
}