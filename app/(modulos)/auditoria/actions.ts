"use server";

import { z } from "zod";
import { exigirRolEnAccion } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TABLAS_AUDITADAS, TAMANO_PAGINA_AUDITORIA } from "./constantes";

export interface Cambio { campo: string; antes: string | null; despues: string | null }
export interface FilaAuditoria {
  id: number;
  fecha: string;
  tabla: string;
  operacion: "INSERT" | "UPDATE" | "DELETE";
  registro_id: string | null;
  usuario: string;
  usuario_rol: string | null;
  cambios: Cambio[];
}
export interface ResultadoAuditoria {
  filas: FilaAuditoria[];
  total: number;
  usuarios: { id: string; nombre: string }[];
}

/** Campos técnicos que no aportan al leer una bitácora. */
const OCULTOS = new Set(["created_at", "updated_at"]);

const esquemaFiltros = z.object({
  tabla: z.string().nullable(),
  operacion: z.enum(["INSERT", "UPDATE", "DELETE"]).nullable(),
  usuarioId: z.string().uuid().nullable(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  pagina: z.number().int().min(0).max(10_000),
});
export type FiltrosAuditoria = z.input<typeof esquemaFiltros>;

function texto(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > 160 ? `${s.slice(0, 157)}…` : s;
}

function calcularCambios(op: string, antes: Record<string, unknown> | null, despues: Record<string, unknown> | null): Cambio[] {
  const claves = new Set([...Object.keys(antes ?? {}), ...Object.keys(despues ?? {})]);
  const cambios: Cambio[] = [];
  for (const c of claves) {
    if (OCULTOS.has(c)) continue;
    const a = antes?.[c], d = despues?.[c];
    if (op === "UPDATE" && JSON.stringify(a) === JSON.stringify(d)) continue; // solo lo que cambió
    cambios.push({ campo: c, antes: texto(a), despues: texto(d) });
  }
  return cambios;
}

/** Hora de Lima (UTC-5, sin horario de verano): "2026-10-07" -> instante UTC. */
const inicioDiaLima = (f: string) => new Date(`${f}T00:00:00-05:00`).toISOString();
const finDiaLima = (f: string) => new Date(`${f}T23:59:59.999-05:00`).toISOString();

export async function consultarAuditoria(filtros: FiltrosAuditoria): Promise<{ ok: true; datos: ResultadoAuditoria } | { ok: false; error: string }> {
  await exigirRolEnAccion("administrador");
  const f = esquemaFiltros.safeParse(filtros);
  if (!f.success) return { ok: false, error: "Filtros no válidos." };
  const { tabla, operacion, usuarioId, desde, hasta, pagina } = f.data;
  if (tabla && !(tabla in TABLAS_AUDITADAS)) return { ok: false, error: "Tabla no válida." };

  const supabase = await createClient();
  let q = supabase.from("auditoria")
    .select("id, fecha, tabla, registro_id, operacion, usuario_id, usuario_rol, datos_anteriores, datos_nuevos", { count: "exact" });
  if (tabla) q = q.eq("tabla", tabla);
  if (operacion) q = q.eq("operacion", operacion);
  if (usuarioId) q = q.eq("usuario_id", usuarioId);
  if (desde) q = q.gte("fecha", inicioDiaLima(desde));
  if (hasta) q = q.lte("fecha", finDiaLima(hasta));
  const { data, count, error } = await q.order("id", { ascending: false }).range(pagina * TAMANO_PAGINA_AUDITORIA, pagina * TAMANO_PAGINA_AUDITORIA + TAMANO_PAGINA_AUDITORIA - 1);
  if (error) return { ok: false, error: "No se pudo consultar la auditoría." };

  const { data: perfiles } = await supabase.from("perfiles").select("id, nombres, apellidos").order("nombres");
  const nombres = new Map((perfiles ?? []).map((p) => [p.id, `${p.nombres} ${p.apellidos}`.trim()]));

  const filas: FilaAuditoria[] = (data ?? []).map((r) => ({
    id: r.id, fecha: r.fecha, tabla: r.tabla, operacion: r.operacion as FilaAuditoria["operacion"], registro_id: r.registro_id,
    usuario: r.usuario_id ? nombres.get(r.usuario_id) ?? "Usuario eliminado" : "Sistema",
    usuario_rol: r.usuario_rol,
    cambios: calcularCambios(r.operacion, r.datos_anteriores as Record<string, unknown> | null, r.datos_nuevos as Record<string, unknown> | null),
  }));
  return {
    ok: true,
    datos: { filas, total: count ?? 0, usuarios: (perfiles ?? []).map((p) => ({ id: p.id, nombre: `${p.nombres} ${p.apellidos}`.trim() })) },
  };
}

