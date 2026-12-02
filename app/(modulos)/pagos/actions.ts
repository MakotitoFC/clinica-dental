"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPermisoEnAccion, exigirRolEnAccion } from "@/lib/auth";
import { redondear } from "@/lib/dinero";
import { createClient } from "@/lib/supabase/server";
import { buscarPacientes } from "../pacientes/actions";

export type Resultado = { ok: true } | { ok: false; error: string };

export interface FilaSaldo {
  paciente_id: string;
  dni: string;
  nombre: string;
  presupuesto: number;
  pagado: number;
  saldo: number;
}

const uuid = z.string().uuid();
const ambos = ["administrador", "asistente", "odontologo"] as const;

function fallo(e: { message: string; code?: string }): Resultado {
  return { ok: false, error: ["42501", "23514", "23503"].includes(e.code ?? "") ? e.message : "No se pudo completar la operación." };
}

/** Saldos por paciente. La búsqueda se hace por acción (no por URL) para no exponer DNI/nombres. */
export async function listarSaldos(termino: string, soloPendientes: boolean): Promise<FilaSaldo[]> {
  await exigirPermisoEnAccion(await exigirRolEnAccion(...ambos), "pagos");
  const supabase = await createClient();

  let ids: string[] | null = null;
  let encontrados: { id: string; dni: string; nombres: string; apellido_paterno: string; apellido_materno: string | null }[] = [];
  if (termino.trim()) {
    encontrados = await buscarPacientes(termino);
    ids = encontrados.map((p) => p.id);
    if (ids.length === 0) return [];
  }

  let q = supabase.from("v_saldo_paciente").select("paciente_id, presupuesto, pagado, saldo").or("presupuesto.gt.0,pagado.gt.0");
  if (ids) q = q.in("paciente_id", ids);
  if (soloPendientes) q = q.gt("saldo", 0);
  const { data, error } = await q.order("saldo", { ascending: false }).limit(60);
  if (error) throw new Error("No se pudieron cargar los saldos.");

  // Las vistas devuelven todas las columnas como anulables: se descartan filas sin paciente.
  const filas = (data ?? []).filter((f): f is typeof f & { paciente_id: string } => f.paciente_id !== null);
  if (!ids) {
    const { data: pacs } = await supabase
      .from("pacientes").select("id, dni, nombres, apellido_paterno, apellido_materno").in("id", filas.map((f) => f.paciente_id));
    encontrados = pacs ?? [];
  }
  const mapa = new Map(encontrados.map((p) => [p.id, p]));
  return filas.map((f) => {
    const p = mapa.get(f.paciente_id);
    return {
      paciente_id: f.paciente_id,
      dni: p?.dni ?? "—",
      nombre: p ? `${p.apellido_paterno} ${p.apellido_materno ?? ""}, ${p.nombres}`.replace(/\s+,/, ",") : "—",
      presupuesto: Number(f.presupuesto), pagado: Number(f.pagado), saldo: Number(f.saldo),
    };
  });
}

const esquemaPago = z.object({
  paciente_id: uuid,
  plan_id: uuid.nullable(),
  cita_id: uuid.nullable(),
  monto: z.number().positive("El monto debe ser mayor que cero").max(1_000_000, "Monto demasiado alto"),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida"),
  medio_pago: z.string().trim().min(1, "Seleccione el medio de pago").max(30),
  observacion: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(300).nullable()),
});
export type EntradaPago = z.input<typeof esquemaPago>;

export async function registrarPago(entrada: EntradaPago): Promise<Resultado & { pagoId?: string }> {
  const perfil = await exigirRolEnAccion(...ambos);
  await exigirPermisoEnAccion(perfil, "pagos");
  const d = esquemaPago.safeParse(entrada);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };
  const supabase = await createClient();
  const monto = redondear(d.data.monto);

  // No cobrar más que el saldo pendiente del tratamiento
  if (d.data.plan_id) {
    const { data: s } = await supabase.from("v_saldo_plan").select("saldo, paciente_id").eq("plan_id", d.data.plan_id).maybeSingle();
    if (!s || s.paciente_id !== d.data.paciente_id) return { ok: false, error: "El tratamiento no corresponde al paciente." };
    if (monto > Number(s.saldo) + 0.001) return { ok: false, error: `El monto excede el saldo pendiente del tratamiento (S/ ${Number(s.saldo).toFixed(2)}).` };
  }

  const { data, error } = await supabase.from("pagos")
    .insert({ ...d.data, monto, registrado_por: perfil.id }).select("id").single();
  if (error) return fallo(error);
  revalidatePath("/pagos");
  revalidatePath(`/pagos/${d.data.paciente_id}`);
  return { ok: true, pagoId: data.id };
}

export async function anularPago(pacienteId: string, pagoId: string, motivo: string): Promise<Resultado> {
  // El asistente cobra pero no anula: solo administrador y odontólogo
  await exigirPermisoEnAccion(await exigirRolEnAccion("administrador", "odontologo"), "pagos");
  const m = z.string().trim().min(3, "Indique el motivo de la anulación").max(300).safeParse(motivo);
  if (!m.success || !uuid.safeParse(pagoId).success || !uuid.safeParse(pacienteId).success) {
    return { ok: false, error: m.success ? "Datos no válidos." : m.error.issues[0].message };
  }
  const supabase = await createClient();
  const { error, count } = await supabase.from("pagos")
    .update({ anulado: true, motivo_anulacion: m.data }, { count: "exact" }).eq("id", pagoId).eq("anulado", false);
  if (error) return fallo(error);
  if (!count) return { ok: false, error: "El pago ya estaba anulado o no existe." };
  revalidatePath("/pagos");
  revalidatePath(`/pagos/${pacienteId}`);
  return { ok: true };
}


/* ------------------------------------------------------------------ gastos (solo administrador) */
const esquemaGasto = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida"),
  concepto: z.string().trim().min(1, "Ingrese el concepto").max(150),
  categoria: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(60).nullable()),
  monto: z.number({ error: "Ingrese un monto válido" }).positive("El monto debe ser mayor que cero").max(1_000_000),
  medio_pago: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(30).nullable()),
  observacion: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(300).nullable()),
});

export async function registrarGasto(entrada: z.input<typeof esquemaGasto>): Promise<Resultado> {
  const perfil = await exigirRolEnAccion("administrador");
  const d = esquemaGasto.safeParse(entrada);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("gastos").insert({ ...d.data, monto: redondear(d.data.monto), registrado_por: perfil.id });
  if (error) return fallo(error);
  revalidatePath("/pagos");
  return { ok: true };
}

export async function anularGasto(id: string, motivo: string): Promise<Resultado> {
  await exigirRolEnAccion("administrador");
  const m = z.string().trim().min(3, "Indique el motivo de la anulación").max(300).safeParse(motivo);
  if (!m.success || !uuid.safeParse(id).success) return { ok: false, error: m.success ? "Datos no válidos." : m.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("gastos").update({ anulado: true, motivo_anulacion: m.data }).eq("id", id).eq("anulado", false);
  if (error) return fallo(error);
  revalidatePath("/pagos");
  return { ok: true };
}
