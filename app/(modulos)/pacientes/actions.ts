"use server";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { revalidatePath } from "next/cache";
import { exigirPermisoEnAccion, exigirRolEnAccion } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { esquemaAnamnesis, esquemaPaciente } from "@/lib/validaciones/paciente";

export type EstadoForm = {
  error?: string;
  errores?: Record<string, string>;
  valores?: Record<string, string>;
  ok?: boolean;
};

export type FilaPaciente = {
  id: string;
  dni: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  celular: string | null;
  activo: boolean;
};

/** Datos de la tarjeta y del panel de detalle de la lista de pacientes. */
export type PacienteTarjeta = FilaPaciente & {
  fecha_nacimiento: string;
  sexo: string;
  correo: string | null;
  direccion: string | null;
  alergias: string | null;
  created_at: string;
  /** Último procedimiento culminado en el plan de tratamiento (null si aún no tiene). */
  ultimo_tratamiento: { nombre: string; fecha: string } | null;
};

const SELECT_TARJETA =
  "id, dni, nombres, apellido_paterno, apellido_materno, celular, activo, fecha_nacimiento, sexo, correo, direccion, created_at, anamnesis ( alergias )";

/** Aplana el embed de anamnesis (relación 1 a 1) en `alergias`. */
function aTarjeta(f: any): PacienteTarjeta {
  const { anamnesis, ...resto } = f;
  const filas = (Array.isArray(anamnesis) ? anamnesis : anamnesis ? [anamnesis] : []) as { alergias: string | null }[];
  const unicas = [...new Set(filas.flatMap((a) => (a.alergias ?? "").split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean)))];
  return { ...resto, alergias: unicas.length ? unicas.join(", ") : null, ultimo_tratamiento: null };
}

function aObjeto(formData: FormData): Record<string, string> {
  return Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
}

function erroresZod(issues: { path: PropertyKey[]; message: string }[]) {
  const errores: Record<string, string> = {};
  for (const i of issues) errores[String(i.path[0])] ??= i.message;
  return errores;
}

/** Búsqueda por DNI o nombre. Se hace por Server Action (no por URL) para no exponer DNI/nombres en la barra de direcciones. */
export async function buscarPacientes(termino: string): Promise<FilaPaciente[]> {
  await exigirRolEnAccion("administrador", "asistente", "odontologo");
  const supabase = await createClient();
  const texto = termino.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().slice(0, 80);

  let consulta = supabase
    .from("pacientes")
    .select("id, dni, nombres, apellido_paterno, apellido_materno, celular, activo")
    .order("apellido_paterno")
    .order("nombres")
    .limit(30);

  if (/^\d+$/.test(texto)) {
    consulta = consulta.like("dni", `${texto}%`);
  } else if (texto) {
    for (const palabra of texto.split(/\s+/)) {
      consulta = consulta.or(
        `nombres.ilike.%${palabra}%,apellido_paterno.ilike.%${palabra}%,apellido_materno.ilike.%${palabra}%`,
      );
    }
  }

  const { data, error } = await consulta;
  if (error) throw new Error("No se pudo buscar pacientes.");
  return data ?? [];
}

/** Lista ordenada alfabéticamente (apellidos, nombres), con búsqueda opcional por DNI o nombre. */
export async function listarPacientes(termino: string): Promise<PacienteTarjeta[]> {
  await exigirRolEnAccion("administrador", "asistente", "odontologo");
  const supabase = await createClient();
  const texto = termino.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().slice(0, 80);

  let consulta = supabase.from("pacientes").select(SELECT_TARJETA)
    .order("apellido_paterno").order("apellido_materno").order("nombres").limit(300);
  if (/^\d+$/.test(texto)) {
    consulta = consulta.like("dni", `${texto}%`);
  } else if (texto) {
    for (const palabra of texto.split(/\s+/)) {
      consulta = consulta.or(`nombres.ilike.%${palabra}%,apellido_paterno.ilike.%${palabra}%,apellido_materno.ilike.%${palabra}%`);
    }
  }
  const { data, error } = await consulta;
  if (error) throw new Error("No se pudo buscar pacientes.");
  const lista = (data ?? []).map(aTarjeta);

  // Último procedimiento culminado por paciente (una sola consulta, sin recorrer paciente por paciente)
  if (lista.length > 0) {
    const ids = new Set(lista.map((p) => p.id));
    const { data: proc } = await supabase
      .from("plan_tratamiento_detalle")
      .select("procedimiento, fecha_culminacion, planes_tratamiento!inner ( episodios_tratamiento!inner ( paciente_id ) )")
      .eq("estado", "culminado")
      .order("fecha_culminacion", { ascending: false })
      .limit(3000);
    const ultimo = new Map<string, { nombre: string; fecha: string }>();
    for (const r of (proc ?? []) as any[]) {
      const pid = r.planes_tratamiento?.episodios_tratamiento?.paciente_id as string | undefined;
      if (pid && ids.has(pid) && !ultimo.has(pid) && r.fecha_culminacion) ultimo.set(pid, { nombre: r.procedimiento, fecha: r.fecha_culminacion });
    }
    for (const p of lista) p.ultimo_tratamiento = ultimo.get(p.id) ?? null;
  }
  return lista;
}

export type ResultadoRegistro = { ok: true; id: string } | { ok?: false; error?: string; errores?: Record<string, string> };

/** Registro por pasos (modal): crea al paciente y, si lo hace el odontólogo, su anamnesis inicial. */
export async function registrarPaciente(
  datosPersonales: Record<string, string>,
  anamnesis: Record<string, string> | null,
): Promise<ResultadoRegistro> {
  const perfil = await exigirRolEnAccion("administrador", "asistente", "odontologo");
  const datos = esquemaPaciente.safeParse(datosPersonales);
  if (!datos.success) return { errores: erroresZod(datos.error.issues) };

  const supabase = await createClient();
  const { data, error } = await supabase.from("pacientes").insert(datos.data).select("id").single();
  if (error) {
    if (error.code === "23505") return { errores: { dni: "Ya existe un paciente con ese DNI" } };
    return { error: "No se pudo registrar al paciente." };
  }

  // La anamnesis solo la escribe el odontólogo (RLS); si viene vacía no se crea el registro.
  // Si fallara, el paciente ya existe y la anamnesis se completa desde la ficha.
  const ficha = anamnesis ? esquemaAnamnesis.safeParse(anamnesis) : null;
  if (perfil.rol === "odontologo" && ficha?.success && Object.values(ficha.data).some(Boolean)) {
    await supabase.from("anamnesis").insert({ paciente_id: data.id, ...ficha.data });
  }
  revalidatePath("/pacientes");
  return { ok: true, id: data.id };
}

/**
 * Elimina un paciente SOLO si no tiene historial: citas, tratamientos, odontogramas o pagos lo impiden
 * (la base de datos los protege con `on delete restrict`). En ese caso se debe desactivar.
 * La anamnesis, si existe, se elimina junto con la ficha.
 */
export async function eliminarPaciente(id: string): Promise<{ ok: boolean; error?: string }> {
  await exigirPermisoEnAccion(await exigirRolEnAccion("administrador", "asistente", "odontologo"), "eliminar_pacientes");
  const supabase = await createClient();
  const { data, error } = await supabase.from("pacientes").delete().eq("id", id).select("id");
  if (error) {
    if (error.code === "23503") return { ok: false, error: "Tiene citas, tratamientos o pagos registrados: no se puede eliminar. Puede desactivarlo." };
    return { ok: false, error: "No se pudo eliminar al paciente." };
  }
  if (!data || data.length === 0) return { ok: false, error: "No se pudo eliminar (falta aplicar la migración 006 en la base de datos)." };
  revalidatePath("/pacientes");
  return { ok: true };
}

/** Edición de los datos personales (modal): devuelve el resultado en vez de redirigir. */
export async function modificarPaciente(id: string, datosPersonales: Record<string, string>): Promise<{ ok: boolean; error?: string; errores?: Record<string, string> }> {
  await exigirRolEnAccion("administrador", "asistente", "odontologo");
  const datos = esquemaPaciente.safeParse(datosPersonales);
  if (!datos.success) return { ok: false, errores: erroresZod(datos.error.issues) };

  const supabase = await createClient();
  const { error } = await supabase.from("pacientes").update(datos.data).eq("id", id);
  if (error) {
    if (error.code === "23505") return { ok: false, errores: { dni: "Ya existe otro paciente con ese DNI" } };
    return { ok: false, error: "No se pudo actualizar al paciente." };
  }
  revalidatePath("/pacientes");
  revalidatePath(`/pacientes/${id}`);
  return { ok: true };
}

export async function cambiarEstadoPaciente(id: string, activo: boolean) {
  await exigirRolEnAccion("administrador", "asistente", "odontologo");
  const supabase = await createClient();
  const { error } = await supabase.from("pacientes").update({ activo }).eq("id", id);
  if (error) throw new Error("No se pudo cambiar el estado del paciente.");
  revalidatePath(`/pacientes/${id}`);
  revalidatePath("/pacientes");
}

export async function guardarAnamnesis(pacienteId: string, _prev: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await exigirRolEnAccion("odontologo");
  const valores = aObjeto(formData);
  const datos = esquemaAnamnesis.safeParse(valores);
  if (!datos.success) return { errores: erroresZod(datos.error.issues), valores };

  const supabase = await createClient();
  const { data: yo } = await supabase.auth.getUser();
  const { error } = await supabase.from("anamnesis").insert({ paciente_id: pacienteId, registrado_por: yo.user?.id ?? null, ...datos.data });
  if (error) return { error: error.code === "23503" ? "El tipo de consulta no existe." : "No se pudo guardar la anamnesis.", valores };
  revalidatePath(`/pacientes/${pacienteId}`);
  return { ok: true, valores };
}
