import type { Rol } from "@/lib/roles";

/**
 * Permisos que el administrador puede activar o desactivar por rol (pantalla Configuración → Permisos por rol).
 * Son restricciones adicionales de la aplicación: nunca amplían lo que la base de datos (RLS) ya prohíbe.
 */
export const PERMISOS = [
  { clave: "pagos", nombre: "Pagos y recibos", detalle: "Entrar al módulo de pagos, registrar y anular pagos, imprimir recibos.", roles: ["asistente", "odontologo"] },
  { clave: "historia_lectura", nombre: "Ver anamnesis y odontograma", detalle: "Solo lectura: el odontólogo es quien los registra y firma.", roles: ["asistente"] },
  { clave: "eliminar_pacientes", nombre: "Eliminar pacientes", detalle: "Solo fichas sin historial (citas, tratamientos o pagos).", roles: ["asistente", "odontologo"] },
] as const satisfies readonly { clave: string; nombre: string; detalle: string; roles: readonly Rol[] }[];

export type ClavePermiso = (typeof PERMISOS)[number]["clave"];

/** Mapa «rol.permiso» → permitido. Lo que no figura se considera permitido (valor de fábrica). */
export type MapaPermisos = Record<string, boolean>;

export const llavePermiso = (rol: Rol, clave: ClavePermiso) => `${rol}.${clave}`;

export function tienePermiso(mapa: MapaPermisos, rol: Rol, clave: ClavePermiso): boolean {
  if (rol === "administrador") return true; // el administrador no tiene restricciones
  return mapa[llavePermiso(rol, clave)] !== false;
}

/** Interpreta el JSON guardado, ignorando claves desconocidas. */
export function leerPermisos(valor: unknown): MapaPermisos {
  const salida: MapaPermisos = {};
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return salida;
  const validas = new Set(PERMISOS.flatMap((p) => p.roles.map((r) => llavePermiso(r, p.clave))));
  for (const [k, v] of Object.entries(valor as Record<string, unknown>)) if (validas.has(k) && typeof v === "boolean") salida[k] = v;
  return salida;
}
