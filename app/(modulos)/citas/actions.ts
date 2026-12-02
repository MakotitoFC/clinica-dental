"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirRolEnAccion } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { dentroDeHorario, inicioValido, textoHorario, type Horario } from "@/lib/horario";
import { ESTADOS_CITA, type Cita } from "./tipos";

export type Resultado<T = undefined> = ({ ok: true } & (T extends undefined ? object : { datos: T })) | { ok: false; error: string };

const uuid = z.string().uuid();
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida");
const msgHorario = (h: Horario) => `El horario de atención es de ${textoHorario(h)}.`;
const hora = z.string().regex(/^\d{2}:\d{2}$/, "Hora no válida");

/** Valida inicio y duración contra el horario configurado; devuelve el mensaje de error o null. */
function errorDeHorarioCita(h: Horario, horaInicio: string, duracion: number): string | null {
  if (!inicioValido(h, horaInicio)) return msgHorario(h);
  if (!dentroDeHorario(h, horaInicio, duracion)) return `La cita (${duracion} min) no cabe en el horario de atención: no puede cruzar un descanso ni pasar del cierre. ${msgHorario(h)}`;
  return null;
}

const esquemaCita = z.object({
  paciente_id: uuid,
  odontologo_id: uuid,
  fecha,
  hora_inicio: hora,
  duracion_min: z.number().int().min(5, "Duración mínima: 5 minutos").max(480),
  motivo: z.string().trim().min(1, "Ingrese el motivo de la cita").max(300),
  tipo: z.string().trim().min(1, "Seleccione el tipo de cita").max(30),
  observaciones: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(500).nullable()),
});
export type EntradaCita = z.input<typeof esquemaCita>;

const SELECT_CITA = `id, paciente_id, odontologo_id, fecha, hora_inicio, duracion_min, motivo, tipo, estado, observaciones, recordatorio_enviado_en,
  tipo_info:tipos_cita ( nombre, cobra, color ),
  paciente:pacientes ( nombres, apellido_paterno, apellido_materno, celular ),
  odontologo:perfiles!citas_odontologo_id_fkey ( nombres, apellidos )`;

/* eslint-disable @typescript-eslint/no-explicit-any */
function aCita(f: any): Cita {
  const p = f.paciente;
  return {
    id: f.id,
    paciente_id: f.paciente_id,
    paciente_nombre: p ? `${p.apellido_paterno} ${p.apellido_materno ?? ""}, ${p.nombres}`.replace(/\s+,/, ",") : "—",
    paciente_celular: p?.celular ?? null,
    odontologo_id: f.odontologo_id,
    odontologo_nombre: f.odontologo ? `${f.odontologo.nombres} ${f.odontologo.apellidos}`.trim() : "—",
    fecha: f.fecha,
    hora_inicio: String(f.hora_inicio).slice(0, 5),
    duracion_min: f.duracion_min,
    motivo: f.motivo,
    tipo: f.tipo,
    tipo_nombre: f.tipo_info?.nombre ?? f.tipo,
    tipo_cobra: f.tipo_info?.cobra ?? true,
    tipo_color: f.tipo_info?.color ?? "#016d94",
    estado: f.estado,
    observaciones: f.observaciones,
    recordatorio_enviado_en: f.recordatorio_enviado_en,
  };
}

/** Devuelve un mensaje si el horario cae dentro de un bloqueo del odontólogo; null si está libre. */
async function hayBloqueo(supabase: Awaited<ReturnType<typeof createClient>>, odontologoId: string, f: string, horaInicio: string, duracion: number): Promise<string | null> {
  const { data } = await supabase.from("bloqueos_agenda").select("hora_inicio, hora_fin, motivo").eq("odontologo_id", odontologoId).eq("fecha", f);
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const ini = min(horaInicio), fin = ini + duracion;
  const b = (data ?? []).find((x) => min(String(x.hora_inicio)) < fin && min(String(x.hora_fin)) > ini);
  return b ? `El odontólogo no está disponible en ese horario${b.motivo ? ` (${b.motivo})` : ""}.` : null;
}

function mensajeError(e: { message: string; code?: string }): string {
  if (e.code === "23P01") return "El odontólogo ya tiene una cita en ese horario.";
  return ["42501", "23514", "23503"].includes(e.code ?? "") ? e.message : "No se pudo completar la operación.";
}

const ambos = ["administrador", "asistente", "odontologo"] as const;

export async function obtenerCitas(desde: string, hasta: string): Promise<Resultado<Cita[]>> {
  await exigirRolEnAccion(...ambos);
  const r = z.object({ desde: fecha, hasta: fecha }).safeParse({ desde, hasta });
  if (!r.success) return { ok: false, error: "Rango de fechas no válido." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("citas").select(SELECT_CITA).gte("fecha", desde).lte("fecha", hasta)
    .order("fecha").order("hora_inicio");
  if (error) return { ok: false, error: "No se pudieron cargar las citas." };
  return { ok: true, datos: (data ?? []).map(aCita) };
}

export async function crearCita(entrada: EntradaCita): Promise<Resultado<Cita>> {
  await exigirRolEnAccion(...ambos);
  const d = esquemaCita.safeParse(entrada);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };
  const errHorario = errorDeHorarioCita((await obtenerConfiguracion()).horario, d.data.hora_inicio, d.data.duracion_min);
  if (errHorario) return { ok: false, error: errHorario };
  const supabase = await createClient();
  const bloqueo = await hayBloqueo(supabase, d.data.odontologo_id, d.data.fecha, d.data.hora_inicio, d.data.duracion_min);
  if (bloqueo) return { ok: false, error: bloqueo };
  const { data, error } = await supabase.from("citas").insert(d.data).select(SELECT_CITA).single();
  if (error) return { ok: false, error: mensajeError(error) };
  revalidatePath("/citas");
  return { ok: true, datos: aCita(data) };
}

export async function cambiarEstadoCita(id: string, estado: string): Promise<Resultado<Cita>> {
  await exigirRolEnAccion(...ambos);
  const e = z.enum(ESTADOS_CITA).safeParse(estado);
  if (!e.success || !uuid.safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("citas").update({ estado: e.data }).eq("id", id).select(SELECT_CITA).single();
  if (error) return { ok: false, error: mensajeError(error) };
  revalidatePath("/citas");
  return { ok: true, datos: aCita(data) };
}

/** Reprogramar: la cita original pasa a "reprogramada" (libera su horario) y se crea la nueva enlazada a ella. */
export async function reprogramarCita(
  id: string, nueva: { fecha: string; hora_inicio: string },
): Promise<Resultado<{ anterior: Cita; nueva: Cita }>> {
  await exigirRolEnAccion(...ambos);
  const v = z.object({ id: uuid, fecha, hora_inicio: hora }).safeParse({ id, ...nueva });
  if (!v.success) return { ok: false, error: v.error.issues[0].message };
  const supabase = await createClient();

  const { data: orig } = await supabase.from("citas").select("*").eq("id", id).maybeSingle();
  if (!orig) return { ok: false, error: "No se encontró la cita." };
  const errHorario = errorDeHorarioCita((await obtenerConfiguracion()).horario, nueva.hora_inicio, orig.duracion_min);
  if (errHorario) return { ok: false, error: errHorario };

  const bloqueo = await hayBloqueo(supabase, orig.odontologo_id, nueva.fecha, nueva.hora_inicio, orig.duracion_min);
  if (bloqueo) return { ok: false, error: bloqueo };

  const { data: ant, error: e1 } = await supabase.from("citas").update({ estado: "reprogramada" }).eq("id", id).select(SELECT_CITA).single();
  if (e1) return { ok: false, error: mensajeError(e1) };

  const { data: nue, error: e2 } = await supabase.from("citas").insert({
    paciente_id: orig.paciente_id, odontologo_id: orig.odontologo_id, fecha: nueva.fecha, hora_inicio: nueva.hora_inicio,
    duracion_min: orig.duracion_min, motivo: orig.motivo, tipo: orig.tipo, observaciones: orig.observaciones, reprogramada_de: id,
  }).select(SELECT_CITA).single();
  if (e2) {
    await supabase.from("citas").update({ estado: orig.estado }).eq("id", id); // deshace
    return { ok: false, error: mensajeError(e2) };
  }
  revalidatePath("/citas");
  return { ok: true, datos: { anterior: aCita(ant), nueva: aCita(nue) } };
}

export async function marcarRecordatorioEnviado(id: string): Promise<Resultado> {
  await exigirRolEnAccion(...ambos);
  if (!uuid.safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  const supabase = await createClient();
  const { error } = await supabase.from("citas").update({ recordatorio_enviado_en: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: mensajeError(error) };
  return { ok: true };
}

/** Citas de una fecha (mañana) cuyo recordatorio aún no se envió. */
export async function recordatoriosPendientes(fechaManana: string): Promise<Resultado<Cita[]>> {
  await exigirRolEnAccion(...ambos);
  if (!fecha.safeParse(fechaManana).success) return { ok: false, error: "Fecha no válida." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("citas").select(SELECT_CITA).eq("fecha", fechaManana).in("estado", ["programada", "confirmada"])
    .is("recordatorio_enviado_en", null).order("hora_inicio");
  if (error) return { ok: false, error: "No se pudieron cargar los recordatorios." };
  return { ok: true, datos: (data ?? []).map(aCita) };
}

/** Cuántas veces el paciente no asistió (seguimiento de inasistencias). */
export async function contarInasistencias(pacienteId: string): Promise<number> {
  await exigirRolEnAccion(...ambos);
  if (!uuid.safeParse(pacienteId).success) return 0;
  const supabase = await createClient();
  const { count } = await supabase.from("citas").select("id", { count: "exact", head: true }).eq("paciente_id", pacienteId).eq("estado", "no_asistio");
  return count ?? 0;
}

/** Citas canceladas o a las que no asistió el paciente y que aún no se reprogramaron (últimos 60 días y futuras). */
export async function pendientesPorReprogramar(): Promise<Resultado<Cita[]>> {
  await exigirRolEnAccion(...ambos);
  const supabase = await createClient();
  const desde = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const { data, error } = await supabase.from("citas").select(SELECT_CITA).in("estado", ["cancelada", "no_asistio"]).gte("fecha", desde).order("fecha", { ascending: false }).limit(200);
  if (error) return { ok: false, error: "No se pudieron cargar los pendientes." };
  const ids = (data ?? []).map((c: any) => c.id as string);
  const { data: hijas } = ids.length ? await supabase.from("citas").select("reprogramada_de").in("reprogramada_de", ids) : { data: [] as any[] };
  const ya = new Set((hijas ?? []).map((h: any) => h.reprogramada_de));
  return { ok: true, datos: (data ?? []).filter((c: any) => !ya.has(c.id)).map(aCita) };
}

/* ------------------------------------------------------------------ bloqueos de agenda */
export interface Bloqueo { id: string; odontologo_id: string; fecha: string; hora_inicio: string; hora_fin: string; motivo: string | null }

export async function listarBloqueos(desde: string, hasta: string): Promise<Resultado<Bloqueo[]>> {
  await exigirRolEnAccion(...ambos);
  if (!fecha.safeParse(desde).success || !fecha.safeParse(hasta).success) return { ok: false, error: "Fechas no válidas." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("bloqueos_agenda").select("id, odontologo_id, fecha, hora_inicio, hora_fin, motivo").gte("fecha", desde).lte("fecha", hasta).order("fecha");
  if (error) return { ok: false, error: "No se pudieron cargar los bloqueos." };
  return { ok: true, datos: (data ?? []).map((b) => ({ ...b, hora_inicio: String(b.hora_inicio).slice(0, 5), hora_fin: String(b.hora_fin).slice(0, 5) })) };
}

/** Crea un bloqueo y devuelve las citas vigentes que quedan dentro de él, para reprogramarlas. */
export async function crearBloqueo(entrada: { odontologo_id: string; fecha: string; hora_inicio: string; hora_fin: string; motivo: string }): Promise<Resultado<{ bloqueo: Bloqueo; afectadas: Cita[] }>> {
  await exigirRolEnAccion("administrador", "asistente");
  const d = z.object({ odontologo_id: uuid, fecha, hora_inicio: hora, hora_fin: hora, motivo: z.string().trim().max(200) }).safeParse(entrada);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };
  if (d.data.hora_fin <= d.data.hora_inicio) return { ok: false, error: "La hora final debe ser posterior a la inicial." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("bloqueos_agenda").insert({ ...d.data, motivo: d.data.motivo || null }).select("id, odontologo_id, fecha, hora_inicio, hora_fin, motivo").single();
  if (error) return { ok: false, error: mensajeError(error) };
  const { data: citas } = await supabase.from("citas").select(SELECT_CITA).eq("odontologo_id", d.data.odontologo_id).eq("fecha", d.data.fecha).in("estado", ["programada", "confirmada", "llego"]);
  const ini = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const afectadas = (citas ?? []).map(aCita).filter((c) => ini(c.hora_inicio) < ini(d.data.hora_fin) && ini(c.hora_inicio) + c.duracion_min > ini(d.data.hora_inicio));
  revalidatePath("/citas");
  return { ok: true, datos: { bloqueo: { ...data, hora_inicio: String(data.hora_inicio).slice(0, 5), hora_fin: String(data.hora_fin).slice(0, 5) }, afectadas } };
}

export async function eliminarBloqueo(id: string): Promise<Resultado> {
  await exigirRolEnAccion("administrador", "asistente");
  if (!uuid.safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  const supabase = await createClient();
  const { error } = await supabase.from("bloqueos_agenda").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo quitar el bloqueo." };
  revalidatePath("/citas");
  return { ok: true };
}
