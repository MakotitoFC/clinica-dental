import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { tienePermiso, type ClavePermiso } from "@/lib/permisos";
import { ROLES, type Rol } from "@/lib/roles";

export type PerfilActual = {
  id: string;
  email: string | undefined;
  nombres: string;
  apellidos: string;
  rol: Rol;
};

/**
 * Perfil activo del usuario autenticado, o null.
 *  - `cache()` de React: dentro de una misma petición (layout + página + componentes) se resuelve UNA sola vez.
 *  - `getClaims()` valida la firma del JWT localmente cuando el proyecto usa claves asimétricas (sin ir a la red).
 *  - El rol y el estado activo se leen SIEMPRE de la base: un usuario desactivado pierde el acceso de inmediato.
 */
export const obtenerPerfil = cache(async (): Promise<PerfilActual | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) return null;

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("id, nombres, apellidos, rol, activo")
    .eq("id", claims.sub)
    .maybeSingle();

  if (!perfil || !perfil.activo || !ROLES.includes(perfil.rol as Rol)) return null;
  return {
    id: perfil.id,
    email: typeof claims.email === "string" ? claims.email : undefined,
    nombres: perfil.nombres,
    apellidos: perfil.apellidos,
    rol: perfil.rol as Rol,
  };
});

/** Para páginas: redirige si no hay sesión o el rol no está permitido. */
export async function requerirRol(...permitidos: Rol[]): Promise<PerfilActual> {
  const perfil = await obtenerPerfil();
  if (!perfil) redirect("/login");
  if (!permitidos.includes(perfil.rol)) redirect("/inicio");
  return perfil;
}

/**
 * Para Server Actions: lanza error si el rol no está permitido.
 * (Segunda capa; la primera es RLS en la base de datos.)
 */
export async function exigirRolEnAccion(...permitidos: Rol[]): Promise<PerfilActual> {
  const perfil = await obtenerPerfil();
  if (!perfil || !permitidos.includes(perfil.rol)) {
    throw new Error("No tiene permiso para realizar esta acción.");
  }
  return perfil;
}

/** Para páginas: además del rol, exige un permiso editable (Configuración → Permisos por rol). */
export async function requerirPermiso(perfil: PerfilActual, clave: ClavePermiso): Promise<void> {
  const config = await obtenerConfiguracion();
  if (!tienePermiso(config.permisos, perfil.rol, clave)) redirect("/inicio");
}

/** Para Server Actions: lanza si el rol no tiene el permiso. */
export async function exigirPermisoEnAccion(perfil: PerfilActual, clave: ClavePermiso): Promise<void> {
  const config = await obtenerConfiguracion();
  if (!tienePermiso(config.permisos, perfil.rol, clave)) throw new Error("Su rol no tiene permiso para esta acción.");
}
