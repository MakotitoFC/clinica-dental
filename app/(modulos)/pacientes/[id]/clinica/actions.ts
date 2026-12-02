"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirRolEnAccion } from "@/lib/auth";
import { piezasDe } from "@/lib/odontograma/geometria";
import { createClient } from "@/lib/supabase/server";

export type Resultado = { ok: true; url?: string } | { ok: false; error: string };

const uuid = z.string().uuid();
const FDI = new Set([...piezasDe("adulto"), ...piezasDe("infantil")]);
const fdi = z.number().int().refine((n) => FDI.has(n), "Pieza dentaria no válida (FDI)");
const texto = (max: number) => z.string().trim().max(max);
const opcional = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), texto(max).nullable());

type Db = Awaited<ReturnType<typeof createClient>>;
type ErrorDb = { message: string; code?: string } | null;

function fallo(e: { message: string; code?: string }): Resultado {
  // Los triggers y restricciones del esquema devuelven mensajes pensados para el usuario.
  return {
    ok: false,
    error: ["42501", "23514", "23503", "23505"].includes(e.code ?? "") ? e.message : "No se pudo completar la operación.",
  };
}
function invalido(e: z.ZodError): Resultado {
  return { ok: false, error: e.issues[0].message };
}
const refrescar = (pacienteId: string) => revalidatePath(`/pacientes/${pacienteId}`);

async function ejecutar(pacienteId: string, fn: (db: Db) => PromiseLike<{ error: ErrorDb }>): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  if (!uuid.safeParse(pacienteId).success) return { ok: false, error: "Paciente no válido." };
  const { error } = await fn(await createClient());
  if (error) return fallo(error);
  refrescar(pacienteId);
  return { ok: true };
}

// ── Atenciones y diagnósticos ────────────────────────────────────────────────
const esquemaAtencion = z.object({
  episodio_id: uuid,
  motivo_consulta: texto(500).min(1, "Ingrese el motivo de consulta"),
  enfermedad_actual: opcional(2000),
  examen_clinico: opcional(2000),
  observaciones: opcional(2000),
});
export async function crearAtencion(pacienteId: string, entrada: z.input<typeof esquemaAtencion>): Promise<Resultado> {
  const d = esquemaAtencion.safeParse(entrada);
  if (!d.success) return invalido(d.error);
  return ejecutar(pacienteId, (db) => db.from("atenciones").insert(d.data));
}

/** Actualiza una atención (motivo y notas clínicas) mientras su episodio siga activo. */
export async function editarAtencion(
  pacienteId: string, id: string, entrada: Omit<z.input<typeof esquemaAtencion>, "episodio_id">,
): Promise<Resultado> {
  const d = esquemaAtencion.omit({ episodio_id: true }).safeParse(entrada);
  if (!d.success) return invalido(d.error);
  if (!uuid.safeParse(id).success) return { ok: false, error: "Registro no válido." };
  return ejecutar(pacienteId, (db) => db.from("atenciones").update(d.data).eq("id", id));
}

const esquemaDiagnostico = z.object({
  atencion_id: uuid,
  pieza_fdi: fdi.nullable(),
  cie10: z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? null : v.trim().toUpperCase()) : v),
    z.string().regex(/^[A-Z]\d{2}(\.[0-9A-Z]{1,4})?$/, "CIE-10 no válido (ej. K02.1)").nullable(),
  ),
  descripcion: texto(500).min(1, "Ingrese la descripción del diagnóstico"),
  tipo: z.enum(["presuntivo", "definitivo"]),
});
export async function agregarDiagnostico(pacienteId: string, entrada: z.input<typeof esquemaDiagnostico>): Promise<Resultado> {
  const d = esquemaDiagnostico.safeParse(entrada);
  if (!d.success) return invalido(d.error);
  return ejecutar(pacienteId, (db) => db.from("diagnosticos").insert(d.data));
}
export async function eliminarDiagnostico(pacienteId: string, id: string): Promise<Resultado> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Registro no válido." };
  return ejecutar(pacienteId, (db) => db.from("diagnosticos").delete().eq("id", id));
}

// ── Plan de tratamiento ──────────────────────────────────────────────────────
export async function crearPlan(pacienteId: string, episodioId: string): Promise<Resultado> {
  if (!uuid.safeParse(episodioId).success) return { ok: false, error: "Episodio no válido." };
  return ejecutar(pacienteId, (db) => db.from("planes_tratamiento").insert({ episodio_id: episodioId }));
}

const esquemaProcedimiento = z.object({
  plan_id: uuid,
  diagnostico_id: uuid.nullable(),
  procedimiento: texto(200).min(1, "Ingrese el procedimiento"),
  pieza_fdi: fdi.nullable(),
  superficies: z.array(z.enum(["V", "P", "L", "M", "D", "O", "I"])).max(5),
  costo: z.number().min(0, "El costo no puede ser negativo").max(1_000_000),
});
export async function agregarProcedimiento(pacienteId: string, entrada: z.input<typeof esquemaProcedimiento>): Promise<Resultado> {
  const d = esquemaProcedimiento.safeParse(entrada);
  if (!d.success) return invalido(d.error);
  return ejecutar(pacienteId, (db) =>
    db.from("plan_tratamiento_detalle").insert({ ...d.data, costo: Math.round(d.data.costo * 100) / 100 }));
}
export async function eliminarProcedimiento(pacienteId: string, id: string): Promise<Resultado> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Registro no válido." };
  return ejecutar(pacienteId, (db) => db.from("plan_tratamiento_detalle").delete().eq("id", id).eq("estado", "pendiente"));
}
/** Marca el procedimiento como culminado; desde ahí puede registrarse en el odontograma de evolución. */
export async function culminarProcedimiento(pacienteId: string, id: string): Promise<Resultado> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Registro no válido." };
  return ejecutar(pacienteId, (db) =>
    db.from("plan_tratamiento_detalle")
      .update({ estado: "culminado", fecha_culminacion: new Date().toISOString().slice(0, 10) }).eq("id", id));
}
export async function cambiarEstadoPlan(pacienteId: string, id: string, estado: string): Promise<Resultado> {
  const e = z.enum(["propuesto", "aprobado", "en_curso", "culminado", "cancelado"]).safeParse(estado);
  if (!e.success || !uuid.safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  return ejecutar(pacienteId, (db) => db.from("planes_tratamiento").update({ estado: e.data }).eq("id", id));
}

/** Plan de ortodoncia: mensualidad de referencia (no obligatoria) y fase (tratamiento o retención). */
export async function configurarOrtodoncia(
  pacienteId: string, id: string, entrada: { es_ortodoncia: boolean; mensualidad: number | null; fase: "tratamiento" | "retencion" },
): Promise<Resultado> {
  const d = z.object({
    es_ortodoncia: z.boolean(),
    mensualidad: z.number().positive("La mensualidad debe ser mayor que cero").max(100000).nullable(),
    fase: z.enum(["tratamiento", "retencion"]),
  }).safeParse(entrada);
  if (!d.success || !uuid.safeParse(id).success) return { ok: false, error: d.success ? "Datos no válidos." : d.error.issues[0].message };
  const campos = d.data.es_ortodoncia ? d.data : { es_ortodoncia: false, mensualidad: null, fase: "tratamiento" as const };
  return ejecutar(pacienteId, (db) => db.from("planes_tratamiento").update(campos).eq("id", id));
}

// ── Recetas ──────────────────────────────────────────────────────────────────
const esquemaReceta = z.object({
  atencion_id: uuid,
  indicaciones_generales: opcional(1000),
  items: z.array(z.object({
    medicamento: texto(150).min(1, "Indique el medicamento"),
    dosis: texto(100).min(1, "Indique la dosis"),
    frecuencia: texto(100).min(1, "Indique la frecuencia"),
    duracion: texto(100).min(1, "Indique la duración"),
    indicaciones: opcional(300),
  })).min(1, "Agregue al menos un medicamento").max(20),
});
export async function crearReceta(pacienteId: string, entrada: z.input<typeof esquemaReceta>): Promise<Resultado> {
  const d = esquemaReceta.safeParse(entrada);
  if (!d.success) return invalido(d.error);
  return ejecutar(pacienteId, (db) =>
    db.rpc("crear_receta", {
      p_atencion: d.data.atencion_id,
      p_indicaciones: d.data.indicaciones_generales ?? "",
      p_items: d.data.items,
    }));
}

// ── Exámenes auxiliares ──────────────────────────────────────────────────────
const esquemaExamen = z.object({
  atencion_id: uuid,
  tipo: z.enum(["radiografia", "tomografia", "otro"]),
  descripcion: texto(300).min(1, "Describa el examen indicado"),
  piezas: z.array(fdi).max(32),
});
export async function crearExamen(pacienteId: string, entrada: z.input<typeof esquemaExamen>): Promise<Resultado> {
  const d = esquemaExamen.safeParse(entrada);
  if (!d.success) return invalido(d.error);
  return ejecutar(pacienteId, (db) =>
    db.rpc("crear_examen", {
      p_atencion: d.data.atencion_id,
      p_tipo: d.data.tipo,
      p_descripcion: d.data.descripcion,
      p_piezas: d.data.piezas,
    }));
}
export async function cambiarEstadoExamen(pacienteId: string, id: string, estado: string): Promise<Resultado> {
  const e = z.enum(["indicado", "realizado", "informado"]).safeParse(estado);
  if (!e.success || !uuid.safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  return ejecutar(pacienteId, (db) => db.from("examenes_auxiliares").update({ estado: e.data }).eq("id", id));
}

const TIPOS_ARCHIVO: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_BYTES = 20 * 1024 * 1024;

/** Sube el resultado (imagen o PDF) al bucket privado `examenes`. Ruta: <paciente>/<examen>/<archivo>. */
export async function subirArchivoExamen(pacienteId: string, examenId: string, formData: FormData): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  if (!uuid.safeParse(pacienteId).success || !uuid.safeParse(examenId).success) return { ok: false, error: "Datos no válidos." };
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, error: "Seleccione un archivo." };
  const ext = TIPOS_ARCHIVO[archivo.type];
  if (!ext) return { ok: false, error: "Solo se aceptan PDF, JPG, PNG o WEBP." };
  if (archivo.size > MAX_BYTES) return { ok: false, error: "El archivo supera los 20 MB." };

  const supabase = await createClient();
  const ruta = `${pacienteId}/${examenId}/${Date.now()}.${ext}`;
  const { error: eSubida } = await supabase.storage.from("examenes").upload(ruta, archivo, { contentType: archivo.type });
  if (eSubida) return { ok: false, error: "No se pudo subir el archivo." };

  const { data: previo } = await supabase.from("examenes_auxiliares").select("estado, archivo_path").eq("id", examenId).maybeSingle();
  const { error } = await supabase.from("examenes_auxiliares").update({
    archivo_path: ruta,
    archivo_nombre: archivo.name.slice(0, 150),
    archivo_mime: archivo.type,
    estado: previo?.estado === "indicado" ? "realizado" : previo?.estado ?? "realizado",
  }).eq("id", examenId);
  if (error) {
    await supabase.storage.from("examenes").remove([ruta]);
    return fallo(error);
  }
  if (previo?.archivo_path) await supabase.storage.from("examenes").remove([previo.archivo_path]);
  refrescar(pacienteId);
  return { ok: true };
}

/** URL firmada de corta duración (60 s) para ver el archivo; el bucket es privado. */
export async function urlArchivoExamen(examenId: string): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  if (!uuid.safeParse(examenId).success) return { ok: false, error: "Datos no válidos." };
  const supabase = await createClient();
  const { data: ex } = await supabase.from("examenes_auxiliares").select("archivo_path").eq("id", examenId).maybeSingle();
  if (!ex?.archivo_path) return { ok: false, error: "El examen no tiene archivo." };
  const { data, error } = await supabase.storage.from("examenes").createSignedUrl(ex.archivo_path, 60);
  if (error || !data) return { ok: false, error: "No se pudo generar el enlace." };
  return { ok: true, url: data.signedUrl };
}
