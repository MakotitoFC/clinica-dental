"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirRolEnAccion } from "@/lib/auth";
import { piezasDe, tramoArco } from "@/lib/odontograma/geometria";
import {
  HALLAZGO_POR_CODIGO, colorDeEstado, estadoForzado, type Estado,
} from "@/lib/odontograma/nomenclaturaMinsa";
import { createClient } from "@/lib/supabase/server";

export type Resultado = { ok: true } | { ok: false; error: string };

const FDI_VALIDAS = new Set([...piezasDe("adulto"), ...piezasDe("infantil")]);
const fdi = z.number().int().refine((n) => FDI_VALIDAS.has(n), "Pieza dentaria no válida (FDI)");
const uuid = z.string().uuid();

const esquemaHallazgo = z.object({
  pieza_fdi: fdi,
  pieza_fdi_fin: fdi.nullable(),
  superficies: z.array(z.enum(["V", "P", "L", "M", "D", "O", "I"])).max(5),
  zona: z.enum(["corona", "raiz"]).nullable(),
  codigo_nts: z.string().min(1),
  estado: z.enum(["bueno", "malo"]).nullable(),
  descripcion: z.string().trim().max(500).nullable(),
  plan_detalle_id: uuid.nullable(),
});
export type EntradaHallazgo = z.infer<typeof esquemaHallazgo>;

function mensaje(e: { message: string; code?: string }): string {
  // Los triggers del esquema devuelven mensajes en español pensados para el usuario.
  return ["42501", "23514", "23503", "23505"].includes(e.code ?? "") ? e.message : "No se pudo completar la operación.";
}

const refrescar = (pacienteId: string) => revalidatePath(`/pacientes/${pacienteId}`);

export async function iniciarEpisodio(pacienteId: string): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  if (!uuid.safeParse(pacienteId).success) return { ok: false, error: "Paciente no válido." };
  const supabase = await createClient();

  const { data: ep, error } = await supabase
    .from("episodios_tratamiento").insert({ paciente_id: pacienteId }).select("id").single();
  if (error) {
    return { ok: false, error: error.code === "23505" ? "El paciente ya tiene un episodio activo." : mensaje(error) };
  }
  const { error: e2 } = await supabase.from("odontogramas").insert([
    { episodio_id: ep.id, tipo: "inicial" },
    { episodio_id: ep.id, tipo: "evolucion" },
  ]);
  if (e2) return { ok: false, error: mensaje(e2) };
  refrescar(pacienteId);
  return { ok: true };
}

export async function agregarHallazgo(pacienteId: string, odontogramaId: string, entrada: EntradaHallazgo): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  const datos = esquemaHallazgo.safeParse(entrada);
  if (!datos.success || !uuid.safeParse(odontogramaId).success) {
    return { ok: false, error: datos.success ? "Odontograma no válido." : datos.error.issues[0].message };
  }
  const d = datos.data;
  const def = HALLAZGO_POR_CODIGO[d.codigo_nts];
  if (!def) return { ok: false, error: "Hallazgo no reconocido por la NTS 150." };

  // Estado y color según la regla de la norma: sólo azul (buen estado) o rojo (mal estado).
  const estado: Estado | null = estadoForzado(def) ?? d.estado;
  if (!estado) return { ok: false, error: "Indique si el hallazgo está en buen o mal estado." };
  if (def.nivel === "superficie" && d.superficies.length === 0) return { ok: false, error: "Seleccione al menos una superficie." };
  if (def.nivel === "pieza" && d.superficies.length > 0) return { ok: false, error: "Este hallazgo se marca en la pieza completa." };
  if (def.rango && !d.pieza_fdi_fin) return { ok: false, error: "Indique la segunda pieza del hallazgo." };
  if (def.rango && d.pieza_fdi_fin) {
    const tramo = tramoArco(d.pieza_fdi, d.pieza_fdi_fin);
    if (!tramo) return { ok: false, error: "Las dos piezas deben ser de la misma arcada (superior o inferior, permanente o decidua)." };
    if (def.rangoTipo === "adyacente" && tramo.length !== 2) return { ok: false, error: "Este hallazgo se registra entre dos piezas vecinas." };
  }
  if (!def.rango && d.pieza_fdi_fin) return { ok: false, error: "Este hallazgo no abarca dos piezas." };

  const supabase = await createClient();
  const { error } = await supabase.from("odontograma_hallazgos").insert({
    odontograma_id: odontogramaId,
    pieza_fdi: d.pieza_fdi,
    pieza_fdi_fin: d.pieza_fdi_fin,
    superficies: d.superficies,
    zona: def.codigo === "FRA" ? (d.zona ?? "corona") : null,
    codigo_nts: def.codigo,
    estado,
    color: colorDeEstado(estado),
    descripcion: d.descripcion,
    plan_detalle_id: d.plan_detalle_id,
  });
  if (error) return { ok: false, error: mensaje(error) };
  refrescar(pacienteId);
  return { ok: true };
}

export async function eliminarHallazgo(pacienteId: string, hallazgoId: string): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  if (!uuid.safeParse(hallazgoId).success) return { ok: false, error: "Registro no válido." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("odontograma_hallazgos").delete({ count: "exact" }).eq("id", hallazgoId);
  if (error) return { ok: false, error: mensaje(error) };
  if (!count) return { ok: false, error: "No se pudo eliminar el registro." };
  refrescar(pacienteId);
  return { ok: true };
}

export async function guardarTextos(
  pacienteId: string, odontogramaId: string, especificaciones: string, observaciones: string,
): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  if (!uuid.safeParse(odontogramaId).success) return { ok: false, error: "Odontograma no válido." };
  const v = z.string().trim().max(4000);
  const esp = v.safeParse(especificaciones), obs = v.safeParse(observaciones);
  if (!esp.success || !obs.success) return { ok: false, error: "El texto es demasiado largo." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("odontogramas")
    .update({ especificaciones: esp.data || null, observaciones: obs.data || null })
    .eq("id", odontogramaId);
  if (error) return { ok: false, error: mensaje(error) };
  refrescar(pacienteId);
  return { ok: true };
}

/** Firma el odontograma. El trigger registra quién y cuándo, y deja bloqueado el inicial. */
export async function firmarOdontograma(pacienteId: string, odontogramaId: string): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  if (!uuid.safeParse(odontogramaId).success) return { ok: false, error: "Odontograma no válido." };
  const supabase = await createClient();
  const { error } = await supabase.from("odontogramas").update({ estado: "firmado" }).eq("id", odontogramaId);
  if (error) return { ok: false, error: mensaje(error) };
  refrescar(pacienteId);
  return { ok: true };
}

/** Culmina el episodio (plan terminado). Un reingreso abrirá un nuevo par inicial/evolución. */
export async function culminarEpisodio(pacienteId: string, episodioId: string): Promise<Resultado> {
  await exigirRolEnAccion("odontologo");
  if (!uuid.safeParse(episodioId).success) return { ok: false, error: "Episodio no válido." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("episodios_tratamiento")
    .update({ estado: "culminado", fecha_cierre: new Date().toISOString().slice(0, 10) })
    .eq("id", episodioId);
  if (error) return { ok: false, error: mensaje(error) };
  refrescar(pacienteId);
  return { ok: true };
}
