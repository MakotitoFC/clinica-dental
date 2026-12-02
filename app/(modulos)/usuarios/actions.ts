"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirRolEnAccion } from "@/lib/auth";
import { ROLES } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface FilaUsuario {
  id: string;
  email: string;
  nombres: string;
  apellidos: string;
  rol: string;
  activo: boolean;
  ultimo_acceso: string | null;
  creado: string;
}

export type Resultado<T = undefined> = ({ ok: true } & (T extends undefined ? object : { datos: T })) | { ok: false; error: string };

const uuid = z.string().uuid();
const vacioANull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

const esquemaUsuario = z.object({
  nombres: z.string().trim().min(1, "Ingrese los nombres").max(80),
  apellidos: z.string().trim().min(1, "Ingrese los apellidos").max(80),
  rol: z.enum(ROLES, { error: "Seleccione el rol" }),
});
const esquemaNuevo = esquemaUsuario.extend({ correo: z.string().trim().toLowerCase().email("Correo no válido").max(120) });
export type EntradaNuevo = z.input<typeof esquemaNuevo>;
export type EntradaEdicion = z.input<typeof esquemaUsuario> & { activo: boolean };

/** Contraseña temporal aleatoria (se muestra una sola vez al administrador). */
const claveTemporal = () => `Mz-${randomBytes(6).toString("base64url")}9a`;

/** El consultorio cuenta con un único odontólogo activo. */
async function hayOtroOdontologoActivo(excepto?: string): Promise<boolean> {
  const supabase = await createClient();
  let q = supabase.from("perfiles").select("id", { count: "exact", head: true }).eq("rol", "odontologo").eq("activo", true);
  if (excepto) q = q.neq("id", excepto);
  const { count } = await q;
  return (count ?? 0) > 0;
}
const MSG_UN_DOCTOR = "El consultorio cuenta con un solo odontólogo. Desactive o cambie de rol al actual antes de registrar otro.";

async function soloAdministrador() {
  return exigirRolEnAccion("administrador");
}

export async function listarUsuarios(): Promise<Resultado<FilaUsuario[]>> {
  await soloAdministrador();
  const supabase = await createClient();
  const { data: perfiles, error } = await supabase
    .from("perfiles").select("id, nombres, apellidos, rol, activo, created_at").order("created_at");
  if (error) return { ok: false, error: "No se pudieron cargar los usuarios." };

  const { data: auth, error: eAuth } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
  if (eAuth) return { ok: false, error: "No se pudieron leer los correos de los usuarios." };
  const porId = new Map(auth.users.map((u) => [u.id, u]));

  return {
    ok: true,
    datos: perfiles.map((p) => ({
      id: p.id, email: porId.get(p.id)?.email ?? "—", nombres: p.nombres, apellidos: p.apellidos, rol: p.rol, activo: p.activo,
      ultimo_acceso: porId.get(p.id)?.last_sign_in_at ?? null, creado: p.created_at,
    })),
  };
}

export async function crearUsuario(entrada: EntradaNuevo): Promise<Resultado<{ clave: string }>> {
  await soloAdministrador();
  const d = esquemaNuevo.safeParse(entrada);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };

  if (d.data.rol === "odontologo" && (await hayOtroOdontologoActivo())) return { ok: false, error: MSG_UN_DOCTOR };

  const clave = claveTemporal();
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email: d.data.correo, password: clave, email_confirm: true,
    user_metadata: { nombres: d.data.nombres, apellidos: d.data.apellidos },
  });
  if (error || !data.user) {
    return { ok: false, error: /already|registered|exists/i.test(error?.message ?? "") ? "Ya existe un usuario con ese correo." : "No se pudo crear el usuario." };
  }

  // El trigger de la base creó el perfil inactivo; se completa y se activa (con RLS del administrador).
  const supabase = await createClient();
  const { error: ePerfil } = await supabase.from("perfiles").update({
    nombres: d.data.nombres, apellidos: d.data.apellidos, rol: d.data.rol,
    activo: true,
  }).eq("id", data.user.id);
  if (ePerfil) {
    await admin.auth.admin.deleteUser(data.user.id); // no deja un usuario sin perfil
    return { ok: false, error: "No se pudo asignar el rol al usuario." };
  }
  revalidatePath("/configuracion");
  return { ok: true, datos: { clave } };
}

/** Cuenta cuántos administradores activos hay aparte de `excepto`. */
async function otrosAdministradoresActivos(excepto: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("perfiles").select("id", { count: "exact", head: true })
    .eq("rol", "administrador").eq("activo", true).neq("id", excepto);
  return count ?? 0;
}

export async function actualizarUsuario(id: string, entrada: EntradaEdicion): Promise<Resultado> {
  const yo = await soloAdministrador();
  const d = esquemaUsuario.safeParse(entrada);
  if (!d.success || !uuid.safeParse(id).success || typeof entrada.activo !== "boolean") {
    return { ok: false, error: d.success ? "Datos no válidos." : d.error.issues[0].message };
  }
  const supabase = await createClient();
  const { data: actual } = await supabase.from("perfiles").select("rol, activo").eq("id", id).maybeSingle();
  if (!actual) return { ok: false, error: "Usuario no encontrado." };

  // Protecciones contra quedarse sin acceso de administración
  if (id === yo.id && (d.data.rol !== "administrador" || !entrada.activo)) {
    return { ok: false, error: "No puede quitarse a sí mismo el rol de administrador ni desactivar su cuenta." };
  }
  if (actual.rol === "administrador" && actual.activo && (d.data.rol !== "administrador" || !entrada.activo)
      && (await otrosAdministradoresActivos(id)) === 0) {
    return { ok: false, error: "Debe quedar al menos un administrador activo." };
  }

  if (d.data.rol === "odontologo" && entrada.activo && (await hayOtroOdontologoActivo(id))) return { ok: false, error: MSG_UN_DOCTOR };

  const { error } = await supabase.from("perfiles").update({
    nombres: d.data.nombres, apellidos: d.data.apellidos, rol: d.data.rol,
    activo: entrada.activo,
  }).eq("id", id);
  if (error) return { ok: false, error: "No se pudo actualizar el usuario." };
  revalidatePath("/configuracion");
  return { ok: true };
}

export async function restablecerClave(id: string): Promise<Resultado<{ clave: string }>> {
  const yo = await soloAdministrador();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  if (id === yo.id) return { ok: false, error: "Para su propia cuenta use la recuperación de contraseña." };
  const clave = claveTemporal();
  const { error } = await createAdminClient().auth.admin.updateUserById(id, { password: clave });
  if (error) return { ok: false, error: "No se pudo restablecer la contraseña." };
  return { ok: true, datos: { clave } };
}

/**
 * Elimina una cuenta SOLO si no tiene registros (atenciones, recetas, pagos… la referencian con `restrict`).
 * En ese caso se debe desactivar para conservar la historia clínica.
 */
export async function eliminarUsuario(id: string): Promise<Resultado> {
  const yo = await soloAdministrador();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  if (id === yo.id) return { ok: false, error: "No puede eliminar su propia cuenta." };
  const supabase = await createClient();
  const { data: actual } = await supabase.from("perfiles").select("rol, activo").eq("id", id).maybeSingle();
  if (!actual) return { ok: false, error: "Usuario no encontrado." };
  if (actual.rol === "administrador" && actual.activo && (await otrosAdministradoresActivos(id)) === 0) {
    return { ok: false, error: "Debe quedar al menos un administrador activo." };
  }
  const { error } = await createAdminClient().auth.admin.deleteUser(id);
  if (error) return { ok: false, error: "Tiene registros en el sistema (atenciones, pagos, citas…): no se puede eliminar. Desactive la cuenta en su lugar." };
  revalidatePath("/configuracion");
  return { ok: true };
}
