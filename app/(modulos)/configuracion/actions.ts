"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirRolEnAccion } from "@/lib/auth";
import { invalidarConfiguracion } from "@/lib/configuracion";
import { errorDeHorario } from "@/lib/horario";
import { leerPermisos, type MapaPermisos } from "@/lib/permisos";
import { createClient } from "@/lib/supabase/server";
import type { TablesUpdate } from "@/types/database";

export type Resultado = { ok: true } | { ok: false; error: string };

const vacioANull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const texto = (max: number) => z.preprocess(vacioANull, z.string().trim().max(max).nullable());

const esquemaDatos = z.object({
  razon_social: z.string().trim().min(1, "Ingrese la razón social").max(150),
  nombre_comercial: texto(100),
  ruc: z.preprocess(vacioANull, z.string().trim().regex(/^\d{11}$/, "El RUC debe tener 11 dígitos").nullable()),
  direccion: texto(200),
  ciudad: texto(80),
  telefono: texto(40),
  correo: z.preprocess(vacioANull, z.string().trim().email("Correo no válido").max(120).nullable()),
  mensaje_pie_recibo: texto(300),
  duracion_cita_defecto: z.number().int().min(5, "La duración mínima es 5 minutos").max(480),
});
export type DatosCentro = z.input<typeof esquemaDatos>;

const esquemaHorario = z.object({
  bloques: z.array(z.object({
    inicio: z.string().regex(/^\d{2}:\d{2}$/, "Hora no válida"),
    fin: z.string().regex(/^(\d{2}:\d{2})$/, "Hora no válida"),
  })).min(1, "Agregue al menos un bloque").max(4, "Máximo 4 bloques"),
});

const TODOS = ["asistente", "odontologo", "administrador"] as const;

function fallo(e: { message: string; code?: string }): Resultado {
  return { ok: false, error: ["42501", "23514"].includes(e.code ?? "") ? e.message : "No se pudo guardar la configuración." };
}

async function actualizar(campos: TablesUpdate<"configuracion_centro">): Promise<Resultado> {
  const supabase = await createClient();
  const { error } = await supabase.from("configuracion_centro").update(campos).eq("id", 1);
  if (error) return fallo(error);
  invalidarConfiguracion();
  revalidatePath("/configuracion");
  return { ok: true };
}

export async function guardarDatosCentro(entrada: DatosCentro): Promise<Resultado> {
  await exigirRolEnAccion(...TODOS);
  const d = esquemaDatos.safeParse(entrada);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };
  return actualizar(d.data);
}

export async function guardarHorario(entrada: z.input<typeof esquemaHorario>): Promise<Resultado> {
  await exigirRolEnAccion(...TODOS);
  const d = esquemaHorario.safeParse(entrada);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };
  const err = errorDeHorario(d.data);
  if (err) return { ok: false, error: err };
  const ordenados = [...d.data.bloques].sort((a, b) => a.inicio.localeCompare(b.inicio));
  return actualizar({ horario: { bloques: ordenados } });
}

// ── Logo (bucket público `marca`) y firma (bucket privado `firmas`) ───────────────────────────
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_BYTES = 1024 * 1024;

/** Comprueba el CONTENIDO del archivo (no solo su extensión o tipo declarado). */
function esImagenValida(bytes: Uint8Array, mime: string): boolean {
  const b = bytes;
  if (mime === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (mime === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (mime === "image/webp") return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
  return false;
}

async function subirImagen(bucket: "marca" | "firmas", prefijo: string, campoRuta: "logo_path" | "firma_path", formData: FormData): Promise<Resultado> {
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, error: "Seleccione una imagen." };
  const ext = EXT[archivo.type];
  if (!ext) return { ok: false, error: "Solo se aceptan imágenes PNG, JPG o WEBP." };
  if (archivo.size > MAX_BYTES) return { ok: false, error: "La imagen supera 1 MB." };
  const cabecera = new Uint8Array(await archivo.slice(0, 16).arrayBuffer());
  if (!esImagenValida(cabecera, archivo.type)) return { ok: false, error: "El archivo no es una imagen válida." };

  const supabase = await createClient();
  const { data: previo } = await supabase.from("configuracion_centro").select(campoRuta).eq("id", 1).maybeSingle();
  const ruta = `${prefijo}-${Date.now()}.${ext}`;
  const { error: eSubida } = await supabase.storage.from(bucket).upload(ruta, archivo, { contentType: archivo.type });
  if (eSubida) return { ok: false, error: "No se pudo subir la imagen." };

  const r = await actualizar(campoRuta === "logo_path" ? { logo_path: ruta } : { firma_path: ruta });
  if (!r.ok) { await supabase.storage.from(bucket).remove([ruta]); return r; }
  const anterior = (previo as Record<string, string | null> | null)?.[campoRuta];
  if (anterior) await supabase.storage.from(bucket).remove([anterior]);
  return r;
}

async function quitarImagen(bucket: "marca" | "firmas", campoRuta: "logo_path" | "firma_path"): Promise<Resultado> {
  const supabase = await createClient();
  const { data } = await supabase.from("configuracion_centro").select(campoRuta).eq("id", 1).maybeSingle();
  const r = await actualizar(campoRuta === "logo_path" ? { logo_path: null } : { firma_path: null });
  const ruta = (data as Record<string, string | null> | null)?.[campoRuta];
  if (r.ok && ruta) await supabase.storage.from(bucket).remove([ruta]);
  return r;
}

export async function subirLogo(formData: FormData): Promise<Resultado> {
  await exigirRolEnAccion(...TODOS);
  return subirImagen("marca", "logo", "logo_path", formData);
}
export async function quitarLogo(): Promise<Resultado> {
  await exigirRolEnAccion(...TODOS);
  return quitarImagen("marca", "logo_path");
}

// La firma es del odontólogo: solo él la sube, la quita o edita su texto.
export async function guardarFirmaTexto(entrada: { nombre: string }): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  const d = z.object({ nombre: texto(100) }).safeParse(entrada);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };
  return actualizar({ firma_nombre: d.data.nombre });
}
export async function subirFirma(formData: FormData): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  return subirImagen("firmas", "firma", "firma_path", formData);
}
export async function quitarFirma(): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  return quitarImagen("firmas", "firma_path");
}

/** Permisos por rol: solo el administrador (lo exigen también la base de datos y un trigger). */
export async function guardarPermisos(entrada: MapaPermisos): Promise<Resultado> {
  await exigirRolEnAccion("administrador");
  return actualizar({ permisos: leerPermisos(entrada) });
}

/* ------------------------------------------------------------------ métodos de pago y catálogo de tratamientos */

const codigoDe = (nombre: string) =>
  nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);

export async function guardarMetodoPago(entrada: { codigo: string | null; nombre: string; activo: boolean }): Promise<Resultado> {
  await exigirRolEnAccion("administrador");
  const d = z.object({ codigo: z.string().nullable(), nombre: z.string().trim().min(1, "Ingrese el nombre").max(40), activo: z.boolean() }).safeParse(entrada);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };
  const supabase = await createClient();
  if (d.data.codigo) {
    const { error } = await supabase.from("metodos_pago").update({ nombre: d.data.nombre, activo: d.data.activo }).eq("codigo", d.data.codigo);
    if (error) return fallo(error);
  } else {
    const codigo = codigoDe(d.data.nombre);
    if (codigo.length < 2) return { ok: false, error: "Use un nombre con letras o números." };
    const { data: ult } = await supabase.from("metodos_pago").select("orden").order("orden", { ascending: false }).limit(1);
    const { error } = await supabase.from("metodos_pago").insert({ codigo, nombre: d.data.nombre, activo: d.data.activo, orden: (ult?.[0]?.orden ?? 0) + 1 });
    if (error) return { ok: false, error: error.code === "23505" ? "Ya existe un método con ese nombre." : "No se pudo guardar." };
  }
  revalidatePath("/configuracion");
  return { ok: true };
}

const esquemaTratamiento = z.object({
  id: z.string().uuid().nullable(),
  nombre: z.string().trim().min(1, "Ingrese el nombre").max(120),
  precio: z.number({ error: "Ingrese un precio válido" }).min(0, "El precio no puede ser negativo").max(1_000_000),
  duracion_min: z.number().int().min(5, "La duración mínima es 5 minutos").max(480).nullable(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color no válido"),
  activo: z.boolean(),
});

export async function guardarTratamiento(entrada: z.input<typeof esquemaTratamiento>): Promise<Resultado> {
  await exigirRolEnAccion("administrador", "odontologo");
  const d = esquemaTratamiento.safeParse(entrada);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };
  const supabase = await createClient();
  const { id, ...campos } = d.data;
  const { error } = id ? await supabase.from("tratamientos").update(campos).eq("id", id) : await supabase.from("tratamientos").insert(campos);
  if (error) return { ok: false, error: error.code === "23505" ? "Ya existe un tratamiento con ese nombre." : "No se pudo guardar." };
  revalidatePath("/configuracion");
  return { ok: true };
}

export async function eliminarTratamiento(id: string): Promise<Resultado> {
  await exigirRolEnAccion("administrador", "odontologo");
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Datos no válidos." };
  const supabase = await createClient();
  const { error } = await supabase.from("tratamientos").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo eliminar." };
  revalidatePath("/configuracion");
  return { ok: true };
}

export async function eliminarMetodoPago(codigo: string): Promise<Resultado> {
  await exigirRolEnAccion("administrador");
  const supabase = await createClient();
  const { error } = await supabase.from("metodos_pago").delete().eq("codigo", codigo);
  if (error) return { ok: false, error: error.code === "23503" ? "Ya se usó en pagos o gastos: no se puede eliminar. Desactívelo." : "No se pudo eliminar." };
  revalidatePath("/configuracion");
  return { ok: true };
}

/* ------------------------------------------------------------------ tipos de cita */
export async function guardarTipoCita(entrada: { codigo: string | null; nombre: string; cobra: boolean; color: string; icono: string; activo: boolean }): Promise<Resultado> {
  await exigirRolEnAccion("administrador");
  const d = z.object({
    codigo: z.string().nullable(), nombre: z.string().trim().min(1, "Ingrese el nombre").max(40), cobra: z.boolean(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color no válido"), icono: z.string().min(1).max(30), activo: z.boolean(),
  }).safeParse(entrada);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };
  const supabase = await createClient();
  if (d.data.codigo) {
    const { error } = await supabase.from("tipos_cita").update({ nombre: d.data.nombre, cobra: d.data.cobra, color: d.data.color, icono: d.data.icono, activo: d.data.activo }).eq("codigo", d.data.codigo);
    if (error) return fallo(error);
  } else {
    const codigo = codigoDe(d.data.nombre);
    if (codigo.length < 2) return { ok: false, error: "Use un nombre con letras o números." };
    const { data: ult } = await supabase.from("tipos_cita").select("orden").order("orden", { ascending: false }).limit(1);
    const { error } = await supabase.from("tipos_cita").insert({ codigo, nombre: d.data.nombre, cobra: d.data.cobra, color: d.data.color, icono: d.data.icono, activo: d.data.activo, orden: (ult?.[0]?.orden ?? 0) + 1 });
    if (error) return { ok: false, error: error.code === "23505" ? "Ya existe un tipo con ese nombre." : "No se pudo guardar." };
  }
  revalidatePath("/configuracion");
  revalidatePath("/citas");
  return { ok: true };
}

export async function eliminarTipoCita(codigo: string): Promise<Resultado> {
  await exigirRolEnAccion("administrador");
  const supabase = await createClient();
  const { error } = await supabase.from("tipos_cita").delete().eq("codigo", codigo);
  if (error) return { ok: false, error: error.code === "23503" ? "Ya hay citas con este tipo: no se puede eliminar. Desactívelo." : "No se pudo eliminar." };
  revalidatePath("/configuracion");
  return { ok: true };
}
