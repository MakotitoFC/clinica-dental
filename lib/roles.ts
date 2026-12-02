/**
 * Tres roles (coinciden con perfiles.rol en la base de datos):
 *  - odontologo    : atención clínica completa (única que registra y firma).
 *  - asistente     : pacientes, citas y pagos (anamnesis y odontograma solo lectura).
 *  - administrador : todo lo del asistente (calendario de los odontólogos, pagos, pacientes) más equipo, auditoría y configuración.
 */
export const ROLES = ["administrador", "odontologo", "asistente"] as const;
export type Rol = (typeof ROLES)[number];

/** Roles que operan la clínica (pacientes, citas, pagos). */
export const ROLES_OPERATIVOS = ["administrador", "odontologo", "asistente"] as const satisfies readonly Rol[];

export const ETIQUETA_ROL: Record<Rol, string> = {
  asistente: "Asistente",
  odontologo: "Odontólogo",
  administrador: "Administrador",
};

/** Cargo que se muestra bajo el nombre en la lista del equipo. */
export const CARGO_ROL: Record<Rol, string> = {
  odontologo: "Odontólogo",
  asistente: "Recepcionista",
  administrador: "Administrador del sistema",
};

export type IconoModulo = "inicio" | "calendar" | "users" | "wallet" | "usuarios" | "auditoria" | "config";

type Modulo = { ruta: string; nombre: string; icono: IconoModulo; roles: readonly Rol[] };

/** Módulos de la aplicación y los roles que pueden entrar (segunda capa tras RLS). */
export const MODULOS: readonly Modulo[] = [
  { ruta: "/dashboard", nombre: "Inicio", icono: "inicio", roles: ROLES_OPERATIVOS },
  { ruta: "/citas", nombre: "Calendario", icono: "calendar", roles: ROLES_OPERATIVOS },
  { ruta: "/pacientes", nombre: "Pacientes", icono: "users", roles: ROLES_OPERATIVOS },
  { ruta: "/pagos", nombre: "Pagos", icono: "wallet", roles: ROLES_OPERATIVOS },
  { ruta: "/auditoria", nombre: "Auditoría", icono: "auditoria", roles: ["administrador"] },
  { ruta: "/configuracion", nombre: "Configuración", icono: "config", roles: ROLES },
];

/** Rutas que existen pero no figuran en el menú (el odontólogo llega a ellas desde la ficha). */
const RUTAS_SOLO_ODONTOLOGO = ["/clinica"];

export function puedeEntrar(rol: Rol, pathname: string): boolean {
  if (RUTAS_SOLO_ODONTOLOGO.some((r) => pathname === r || pathname.startsWith(r + "/"))) return rol === "odontologo";
  const modulo = MODULOS.find((m) => pathname === m.ruta || pathname.startsWith(m.ruta + "/"));
  if (!modulo) return true; // rutas sin módulo (p. ej. /inicio) las ve cualquier usuario activo
  return modulo.roles.includes(rol);
}

export function rutaInicial(rol: Rol): string {
  void rol;
  return "/dashboard";
}
