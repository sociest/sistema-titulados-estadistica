export interface TutorialItem {
  id: string;
  titulo: string;
  descripcion: string;
  archivo: string;
}

export const TUTORIALES_KARDEX: TutorialItem[] = [
  {
    id: "kardex-solicitudes",
    titulo: "1. Solicitudes de titulación (revisar, rechazar y aceptar)",
    descripcion: "Bandeja de solicitudes de egresados, rechazo con motivo y validación en visor con año de titulación.",
    archivo: "/videos/kardex/01-solicitudes.mp4",
  },
  {
    id: "kardex-registrar",
    titulo: "2. Registrar nueva persona y datos oficiales (K)",
    descripcion: "Alta individual de titulados y egresados con verificación de cédula en tiempo real.",
    archivo: "/videos/kardex/02-registrar-persona.mp4",
  },
  {
    id: "kardex-padron",
    titulo: "3. Buscar, filtrar y ordenar el padrón",
    descripcion: "Uso de filtros por tipo, modalidad, estado laboral, ordenamiento por columnas y selección.",
    archivo: "/videos/kardex/03-buscar-filtrar-ordenar.mp4",
  },
  {
    id: "kardex-editar-eliminar",
    titulo: "4. Editar ficha y eliminar registro con motivo",
    descripcion: "Actualización de campos oficiales con resumen de cambios y eliminación física auditada.",
    archivo: "/videos/kardex/04-editar-eliminar.mp4",
  },
  {
    id: "kardex-importar",
    titulo: "5. Importar padrón desde Excel y CSV",
    descripcion: "Descarga de plantillas oficiales, carga masiva y validación de registros.",
    archivo: "/videos/kardex/05-importar.mp4",
  },
  {
    id: "kardex-exportar",
    titulo: "6. Exportar datos en Excel y CSV",
    descripcion: "Vista previa de columnas, conteo real y generación de archivos descargables.",
    archivo: "/videos/kardex/06-exportar.mp4",
  },
  {
    id: "kardex-indicadores",
    titulo: "7. Indicadores completos de Titulados y Egresados",
    descripcion: "Acceso al panel completo de métricas, filtros y gráficos de egresados por año e intención.",
    archivo: "/videos/kardex/07-indicadores.mp4",
  },
  {
    id: "kardex-imprimir-pdf",
    titulo: "8. Imprimir indicadores PDF con firma institucional",
    descripcion: "Generación de informe oficial en PDF con firma (Lic., M. Sc., Ph. D.) y vista previa embebida.",
    archivo: "/videos/kardex/08-imprimir-pdf.mp4",
  },
];

export const TUTORIALES_ADMIN: TutorialItem[] = [
  {
    id: "admin-dashboard",
    titulo: "1. Dashboard de indicadores e impresión PDF con firma",
    descripcion: "KPIs oficiales de Titulados y Egresados, firma institucional y vista previa PDF.",
    archivo: "/videos/admin/01-dashboard-pdf.mp4",
  },
  {
    id: "admin-personas",
    titulo: "2. Gestión del padrón de personas",
    descripcion: "Búsqueda, filtros, registro individual, edición y eliminación auditada.",
    archivo: "/videos/admin/02-personas.mp4",
  },
  {
    id: "admin-importar",
    titulo: "3. Importación masiva desde Excel y CSV",
    descripcion: "Carga de plantillas oficiales y control de sobrescritura.",
    archivo: "/videos/admin/03-importar.mp4",
  },
  {
    id: "admin-exportar",
    titulo: "4. Exportación completa en Excel y CSV",
    descripcion: "Exportación multi-hoja en Excel y streaming CSV sin límite de filas.",
    archivo: "/videos/admin/04-exportar.mp4",
  },
  {
    id: "admin-usuarios",
    titulo: "5. Administración de usuarios y roles",
    descripcion: "Gestión de cuentas de Administrador, Kardex, Titulados y Egresados.",
    archivo: "/videos/admin/05-usuarios.mp4",
  },
  {
    id: "admin-noticias",
    titulo: "6. Gestión de noticias y comunicados",
    descripcion: "Creación, publicación y edición de noticias institucionales.",
    archivo: "/videos/admin/06-noticias.mp4",
  },
  {
    id: "admin-correo",
    titulo: "7. Envío y configuración de correos",
    descripcion: "Comunicación institucional y pruebas de correo electrónico.",
    archivo: "/videos/admin/07-correo.mp4",
  },
  {
    id: "admin-auditoria",
    titulo: "8. Registro de auditoría del sistema",
    descripcion: "Consulta y trazabilidad de acciones administrativas y de Kardex.",
    archivo: "/videos/admin/08-auditoria.mp4",
  },
];
