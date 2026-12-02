"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirRolEnAccion } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type Resultado = { ok: true; url?: string } | { ok: false; error: string };

const uuid = z.string().uuid();
const MIMES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX = 15 * 1024 * 1024;

/** Sube un archivo del paciente (PDF o imagen, máx. 15 MB) al bucket privado `archivos` y lo registra. */
export async function subirArchivo(pacienteId: string, formData: FormData): Promise<Resultado> {
  const perfil = await exigirRolEnAccion("administrador", "odontologo", "asistente");
  if (!uuid.safeParse(pacienteId).success) return { ok: false, error: "Paciente no válido." };
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, error: "Elija un archivo." };
  if (!MIMES.includes(archivo.type)) return { ok: false, error: "Solo se admiten PDF, JPG, PNG o WEBP." };
  if (archivo.size > MAX) return { ok: false, error: "El archivo supera los 15 MB." };
  const descripcion = String(formData.get("descripcion") ?? "").trim().slice(0, 300) || null;
  let atencionId = String(formData.get("atencion_id") ?? "") || null;
  const examenId = String(formData.get("examen_id") ?? "") || null;
  const supabase = await createClient();
  let estadoExamen: string | null = null;
  if (examenId) {
    // El resultado de un examen hereda la atención del examen
    const { data: ex } = uuid.safeParse(examenId).success
      ? await supabase.from("examenes_auxiliares").select("atencion_id, estado").eq("id", examenId).maybeSingle()
      : { data: null };
    if (!ex) return { ok: false, error: "El examen elegido no es válido." };
    atencionId = ex.atencion_id;
    estadoExamen = ex.estado;
  }
  if (atencionId) {
    // La atención debe existir y ser de este mismo paciente
    const { data: at } = await supabase.from("atenciones").select("id, ep:episodios_tratamiento!inner ( paciente_id )").eq("id", atencionId).maybeSingle();
    const ep = at?.ep as { paciente_id: string } | { paciente_id: string }[] | null | undefined;
    const dueno = Array.isArray(ep) ? ep[0]?.paciente_id : ep?.paciente_id;
    if (!uuid.safeParse(atencionId).success || dueno !== pacienteId) return { ok: false, error: "La atención elegida no es válida." };
  }

  const id = randomUUID();
  const nombreSeguro = archivo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80) || "archivo";
  const ruta = `${pacienteId}/${id}/${nombreSeguro}`;
  const { error: e1 } = await supabase.storage.from("archivos").upload(ruta, archivo, { contentType: archivo.type, upsert: false });
  if (e1) return { ok: false, error: "No se pudo subir el archivo." };
  const { error: e2 } = await supabase.from("archivos_paciente").insert({
    id, paciente_id: pacienteId, nombre: archivo.name.slice(0, 150), descripcion, ruta, mime: archivo.type, tamano: archivo.size, subido_por: perfil.id, anotaciones: [], ...(atencionId ? { atencion_id: atencionId } : {}), ...(examenId ? { examen_id: examenId } : {}),
  });
  if (e2) {
    await supabase.storage.from("archivos").remove([ruta]); // no deja un archivo huérfano
    return { ok: false, error: /atencion_id|examen_id/.test(e2.message) ? "Falta aplicar las migraciones 014 y 015 en Supabase." : "No se pudo registrar el archivo." };
  }
  // Con el resultado cargado, un examen «indicado» pasa a «realizado»
  if (examenId && estadoExamen === "indicado") await supabase.from("examenes_auxiliares").update({ estado: "realizado" }).eq("id", examenId);
  revalidatePath(`/pacientes/${pacienteId}`);
  return { ok: true };
}

/** Enlace temporal (5 min) para ver o descargar el archivo. */
export async function urlArchivo(id: string): Promise<Resultado> {
  await exigirRolEnAccion("administrador", "odontologo", "asistente");
  if (!uuid.safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  const supabase = await createClient();
  const { data: fila } = await supabase.from("archivos_paciente").select("ruta").eq("id", id).maybeSingle();
  if (!fila) return { ok: false, error: "No se encontró el archivo." };
  const { data, error } = await supabase.storage.from("archivos").createSignedUrl(fila.ruta, 300);
  if (error || !data) return { ok: false, error: "No se pudo abrir el archivo." };
  return { ok: true, url: data.signedUrl };
}

export async function eliminarArchivo(pacienteId: string, id: string): Promise<Resultado> {
  await exigirRolEnAccion("administrador", "odontologo");
  if (!uuid.safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  const supabase = await createClient();
  const { data: fila } = await supabase.from("archivos_paciente").select("ruta").eq("id", id).maybeSingle();
  if (!fila) return { ok: false, error: "No se encontró el archivo." };
  const { error } = await supabase.from("archivos_paciente").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo eliminar el archivo." };
  await supabase.storage.from("archivos").remove([fila.ruta]);
  revalidatePath(`/pacientes/${pacienteId}`);
  return { ok: true };
}

/* ------------------------------------------------------------------ anotaciones sobre imágenes */
const PROPOSITOS = ["hallazgo", "tratar", "referencia", "nota"] as const;
const esquemaAnotaciones = z.array(z.object({
  id: z.string().max(40),
  tipo: z.enum(["lapiz", "linea", "flecha", "circulo", "texto"]),
  proposito: z.enum(PROPOSITOS),
  grosor: z.number().min(1).max(12),
  puntos: z.array(z.tuple([z.number().min(-0.5).max(1.5), z.number().min(-0.5).max(1.5)])).min(1).max(1500),
  texto: z.string().trim().max(120).optional(),
})).max(300);
export type Anotacion = z.infer<typeof esquemaAnotaciones>[number];

/** Enlace temporal y anotaciones guardadas del archivo (se piden juntos al abrir el visor). */
export async function abrirArchivo(id: string): Promise<{ ok: true; url: string; anotaciones: Anotacion[] } | { ok: false; error: string }> {
  await exigirRolEnAccion("administrador", "odontologo", "asistente");
  if (!uuid.safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  const supabase = await createClient();
  const { data: fila } = await supabase.from("archivos_paciente").select("ruta, anotaciones").eq("id", id).maybeSingle();
  if (!fila) return { ok: false, error: "No se encontró el archivo." };
  const { data, error } = await supabase.storage.from("archivos").createSignedUrl(fila.ruta, 600);
  if (error || !data) return { ok: false, error: "No se pudo abrir el archivo." };
  const ok = esquemaAnotaciones.safeParse(fila.anotaciones);
  return { ok: true, url: data.signedUrl, anotaciones: ok.success ? ok.data : [] };
}

/** Guarda la capa de anotaciones (solo el odontólogo). El archivo original no cambia. */
export async function guardarAnotaciones(id: string, anotaciones: Anotacion[]): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  if (!uuid.safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  const d = esquemaAnotaciones.safeParse(anotaciones);
  if (!d.success) return { ok: false, error: "Las anotaciones no son válidas." };
  const supabase = await createClient();
  const { error } = await supabase.from("archivos_paciente").update({ anotaciones: d.data }).eq("id", id);
  if (error) return { ok: false, error: "No se pudieron guardar las anotaciones." };
  return { ok: true };
}
