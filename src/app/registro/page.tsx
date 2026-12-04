"use client";
import { useEffect, useState } from "react";
import { GraduationCap, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import TurnstileWidget from "@/components/TurnstileWidget";
import InfoTooltip from "@/components/InfoTooltip";

/**
 * /registro  ·  Alta pública de egresados (decisión D5, opción B).
 *
 * Es la contraparte de `POST /api/registro`. El formulario pide solo lo que el egresado
 * sabe de sí mismo y lo que la ley exige; el resto lo completa el administrador al
 * validar la solicitud.
 *
 * El registro NO queda activo al enviarlo: nace PENDIENTE, se envía un enlace al correo
 * para verificarlo, y hasta que un administrador lo valida no cuenta en el sistema ni
 * permite iniciar sesión. El mensaje final lo dice con claridad para que nadie crea que
 * con este formulario ya quedó incorporado.
 */

type Resultado =
  | { estado: "enviado"; mensaje: string; enlaceDevuelto: boolean }
  | { estado: "error"; mensaje: string; campos?: Record<string, string[]> };

const inp =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm text-[var(--fg)] outline-none focus:ring-2 focus:ring-blue-600/40";

const err = "mt-1 text-xs font-semibold text-red-600";

/**
 * Versión del aviso de privacidad. Debe coincidir con `VERSION_AVISO_PRIVACIDAD` en
 * `lib/validaciones.ts`: el servidor rechaza el registro si no coinciden, para que nadie
 * acepte un aviso distinto del que se le mostró.
 */
const VERSION_AVISO = "1.0.0";

export default function PaginaRegistro() {
  const [f, setF] = useState({
    tipo: "EGRESADO",
    apPaterno: "",
    apMaterno: "",
    nombre: "",
    cedulaIdentidad: "",
    genero: "PREFIERO_NO_DECIR",
    correoElectronico: "",
    telefono: "",
    anioTitulacion: "",
    modalidadTitulacion: "",
  } as Record<string, string>);
  const [planeaTitularse, setPlaneaTitularse] = useState("");
  const [inicioProceso, setInicioProceso] = useState("");
  const [motivo, setMotivo] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [acepta, setAcepta] = useState(false);
  const [r, setR] = useState<Resultado | null>(null);

  useEffect(() => {
    document.title = "Registro | Seguimiento a Titulados";
  }, []);

  const set = (k: string, v: string) => setF((prev) => ({ ...prev, [k]: v }));

  const esTitulado = f.tipo === "TITULADO";
  const pideMotivo =
    !esTitulado &&
    (planeaTitularse === "NO" ||
      planeaTitularse === "NO_SABE" ||
      (planeaTitularse === "SI" && inicioProceso === "NO"));

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    // Guarda frente a un envío con Enter desde cualquier campo, que es la forma
    // habitual de saltarse la casilla si el botón está deshabilitado pero no bloqueado.
    if (!acepta) {
      setR({
        estado: "error",
        mensaje: "Debe leer y aceptar el aviso de privacidad para enviar la solicitud.",
        campos: { consentimientoPrivacidad: ["Obligatorio"] },
      });
      return;
    }
    setEnviando(true);
    setR(null);

    // Se manda exactamente lo que el esquema acepta: si el valor de un desplegable está
    // vacío, la clave no viaja, para que el servidor aplique su propia validación.
    const cuerpo: Record<string, unknown> = {
      tipo: f.tipo,
      apPaterno: f.apPaterno,
      apMaterno: f.apMaterno,
      nombre: f.nombre,
      cedulaIdentidad: f.cedulaIdentidad,
      genero: f.genero,
      correoElectronico: f.correoElectronico,
    };
    const opcionales: Array<[string, string]> = [
      ["telefono", f.telefono],
      ["anioTitulacion", f.anioTitulacion],
      ["modalidadTitulacion", f.modalidadTitulacion],
    ];
    for (const [k, v] of opcionales) if (v) cuerpo[k] = v;

    if (!esTitulado) {
      cuerpo.planeaTitularse = planeaTitularse;
      if (planeaTitularse === "SI" && inicioProceso) cuerpo.inicioProcesoTitulacion = inicioProceso;
      if (pideMotivo && motivo) cuerpo.motivoNoTitulacion = motivo;
    }

    // Consentimiento: viaja como `true` literal y con la versión del aviso mostrado. El
    // servidor no guarda este valor tal cual, sino la constancia (fecha del servidor +
    // versión), pero lo exige para poder rechazar un envío sin consentimiento aunque la
    // validación del cliente se hubiera saltado.
    cuerpo.consentimientoPrivacidad = true;
    cuerpo.versionAvisoPrivacidad = VERSION_AVISO;
    cuerpo.turnstileToken = turnstileToken;

    try {
      const res = await fetch("/api/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const data = await res.json();

      if (res.ok || res.status === 202) {
        setR({
          estado: "enviado",
          mensaje: data.mensaje ?? "Su solicitud fue registrada.",
          // La API responde igual exista o no la cédula, para no permitir enumerar quién
          // está en el sistema. Solo cuando el registro se acaba de crear y no hay SMTP, la
          // respuesta trae el enlace de verificación; ese es el único caso en el que esta
          // nota del servidor corresponde mostrarse.
          enlaceDevuelto: Boolean(data.enlaceVerificacion),
        });
      } else {
        setR({ estado: "error", mensaje: data.error ?? "No se pudo enviar la solicitud.", campos: data.campos });
        setTurnstileToken(null);
        setTurnstileResetKey((k) => k + 1);
      }
    } catch {
      setR({ estado: "error", mensaje: "Error de red. Intente nuevamente." });
      setTurnstileToken(null);
      setTurnstileResetKey((k) => k + 1);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-h-screen px-4 py-12 text-[var(--fg)]">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <span className="w-11 h-11 rounded-xl bg-[var(--nav-bg)] flex items-center justify-center">
            <GraduationCap className="w-6 h-6 text-amber-300" />
          </span>
          <div>
            <h1 className="text-xl font-black tracking-tight">Registro de egresados y titulados</h1>
            <p className="text-xs font-semibold text-[var(--muted)] uppercase tracking-wider">
              Facultad de Ciencias · Universidad Mayor de San Andrés
            </p>
          </div>
        </div>

        {/* ── Aviso de privacidad (ISO/IEC 27701:2025 · Ley 1405 art. 5) ──────── */}
        <section
          aria-labelledby="aviso-titulo"
          className="rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 p-5 mb-5 text-xs sm:text-sm leading-relaxed space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="aviso-titulo" className="font-black text-sm sm:text-base">
              Aviso de privacidad y consentimiento
            </h2>
            <InfoTooltip
              align="right"
              side="bottom"
              title={`Detalles del tratamiento (v${VERSION_AVISO})`}
              content="Responsable: Carrera de Estadística, UMSA. Datos recabados: identificación, contacto, año y modalidad de titulación o situación de egreso. Los reportes publicados son agregados anónimos. Al enviar se registra fecha, hora e IP del consentimiento."
            />
          </div>
          <p className="text-xs text-[var(--muted)]">
            La Carrera de Estadística (UMSA) utiliza sus datos con{" "}
            <strong>consentimiento</strong> exclusivo para seguimiento institucional y
            estadísticas agregadas (Ley N° 1405), tras verificar su correo y validación
            administrativa. Puede ejercer sus derechos de <strong>acceso</strong>,{" "}
            <strong>corregir</strong>, solicitar una <strong>copia</strong> o pedir la{" "}
            <strong>supresión</strong> de sus datos desde su cuenta.
          </p>
        </section>

        {r?.estado === "enviado" && (
          <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 p-5 mb-6">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 mb-2">
              <CheckCircle2 className="w-5 h-5" />
              <h2 className="font-bold">Solicitud recibida</h2>
            </div>
            <p className="text-sm text-emerald-900 dark:text-emerald-100">{r.mensaje}</p>
            {r.enlaceDevuelto && (
              <p className="text-xs text-emerald-800 dark:text-emerald-200 mt-3">
                <strong>Nota del servidor:</strong> no hay servicio de correo configurado en
                esta instalación, así que el enlace de verificación quedó registrado en la
                consola del servidor.
              </p>
            )}
          </div>
        )}

        {r?.estado === "error" && (
          <div className="rounded-2xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 p-5 mb-6">
            <div className="flex items-center gap-2 text-red-700 dark:text-red-300 mb-2">
              <AlertTriangle className="w-5 h-5" />
              <h2 className="font-bold">No se pudo enviar</h2>
            </div>
            <p className="text-sm text-red-900 dark:text-red-100">{r.mensaje}</p>
            {r.campos && (
              <ul className="mt-2 text-xs text-red-800 dark:text-red-200 space-y-1">
                {Object.entries(r.campos).map(([campo, msgs]) => (
                  <li key={campo}>
                    <b>{campo}:</b> {msgs.join(", ")}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <form onSubmit={enviar} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-4">
          <h2 className="text-sm font-black uppercase tracking-widest text-[var(--muted)]">Datos personales</h2>

          <div className="grid sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide">Apellido paterno</span>
              <input className={inp} value={f.apPaterno} onChange={(e) => set("apPaterno", e.target.value)} />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide">Apellido materno</span>
              <input className={inp} value={f.apMaterno} onChange={(e) => set("apMaterno", e.target.value)} />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide">Nombre(s)</span>
              <input className={inp} value={f.nombre} onChange={(e) => set("nombre", e.target.value)} />
            </label>
            <p className="sm:col-span-3 text-[11px] text-[var(--muted)]">
              Cualquiera de los tres puede ir vacío, pero no los tres a la vez.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide">Cédula de identidad *</span>
              <input required placeholder="1234567" className={inp} value={f.cedulaIdentidad} onChange={(e) => set("cedulaIdentidad", e.target.value)} />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide">Correo electrónico *</span>
              <input required type="email" placeholder="nombre@correo.com" className={inp} value={f.correoElectronico} onChange={(e) => set("correoElectronico", e.target.value)} />
              <span className="text-[11px] text-[var(--muted)]">Aquí le enviaremos el enlace de verificación.</span>
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide">Género *</span>
              <select className={inp} value={f.genero} onChange={(e) => set("genero", e.target.value)}>
                <option value="PREFIERO_NO_DECIR">Prefiero no decir</option>
                <option value="MASCULINO">Masculino</option>
                <option value="FEMENINO">Femenino</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide">Teléfono</span>
              <input className={inp} value={f.telefono} onChange={(e) => set("telefono", e.target.value)} />
            </label>
          </div>

          <h2 className="text-sm font-black uppercase tracking-widest text-[var(--muted)] pt-2">Situación académica</h2>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide">¿Está titulado o es egresado? *</span>
              <select className={inp} value={f.tipo} onChange={(e) => set("tipo", e.target.value)}>
                <option value="EGRESADO">Egresado</option>
                <option value="TITULADO">Titulado</option>
              </select>
            </label>
            {esTitulado && (
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide">Modalidad de titulación *</span>
                <select className={inp} value={f.modalidadTitulacion} onChange={(e) => set("modalidadTitulacion", e.target.value)}>
                  <option value="">Seleccione…</option>
                  {["TESIS", "PROYECTO DE GRADO", "EXAMEN DE GRADO", "TRABAJO DIRIGIDO", "EXCELENCIA", "OTRO"].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {esTitulado && (
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide">Año de titulación *</span>
              <input inputMode="numeric" className={inp} value={f.anioTitulacion} onChange={(e) => set("anioTitulacion", e.target.value)} />
            </label>
          )}

          {!esTitulado && (
            <>
              <h2 className="text-sm font-black uppercase tracking-widest text-[var(--muted)] pt-2">Titulación</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide">¿Planea titularse? *</span>
                  <select className={inp} value={planeaTitularse} onChange={(e) => setPlaneaTitularse(e.target.value)}>
                    <option value="">Seleccione…</option>
                    <option value="SI">Sí</option>
                    <option value="NO">No</option>
                    <option value="NO_SABE">No sabe</option>
                  </select>
                </label>
                {planeaTitularse === "SI" && (
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wide">¿Ya inició el proceso? *</span>
                    <select className={inp} value={inicioProceso} onChange={(e) => setInicioProceso(e.target.value)}>
                      <option value="">Seleccione…</option>
                      <option value="SI">Sí</option>
                      <option value="NO">No</option>
                    </select>
                  </label>
                )}
              </div>

              {pideMotivo && (
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide">Motivo de no titulación *</span>
                  <select className={inp} value={motivo} onChange={(e) => setMotivo(e.target.value)}>
                    <option value="">Seleccione…</option>
                    <option value="LABORAL">Motivo laboral</option>
                    <option value="ECONOMICO">Motivo económico</option>
                    <option value="PERSONAL">Motivo personal</option>
                    <option value="EN_PROCESO">Está en proceso</option>
                    <option value="OTRO">Otro</option>
                  </select>
                </label>
              )}
            </>
          )}

          <label
            className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 cursor-pointer"
          >
            <input
              type="checkbox"
              required
              checked={acepta}
              onChange={(e) => setAcepta(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-blue-800"
            />
            <span className="text-xs leading-relaxed">
              He leído el{" "}
              <strong className="font-bold">aviso de privacidad</strong> y acepto el
              tratamiento de mis datos para los fines indicados en él. Entiendo que puedo
              retirar este consentimiento en cualquier momento.
              {r?.estado === "error" && r.campos?.consentimientoPrivacidad && (
                <span className="block mt-1 font-semibold text-red-600">
                  {r.campos.consentimientoPrivacidad.join(", ")}
                </span>
              )}
            </span>
          </label>

          <div className="flex justify-center">
            <TurnstileWidget
              resetKey={turnstileResetKey}
              onSuccess={(token) => setTurnstileToken(token)}
              onExpire={() => setTurnstileToken(null)}
              onError={() => setTurnstileToken(null)}
            />
          </div>

          <button
            type="submit"
            disabled={enviando || !acepta}
            className="w-full sm:w-auto px-6 py-3 rounded-xl font-black uppercase tracking-wide text-white bg-[var(--nav-bg)] hover:opacity-90 disabled:opacity-60 transition inline-flex items-center justify-center gap-2"
          >
            {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {enviando ? "Enviando…" : "Enviar solicitud"}
          </button>

          <p className="text-xs text-[var(--muted)]">
            Los campos marcados con * son obligatorios. Si ya está registrado, su solicitud
            no se duplicará: revise el correo de contacto que registró.
          </p>
        </form>
      </div>
    </div>
  );
}