import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { DatosClinicos, Fila } from "./datos";

export type ClaveEvento = "cita" | "atencion" | "procedimiento" | "pago" | "receta" | "examen" | "archivo";

export interface Evento {
  id: string;
  clave: ClaveEvento;
  /** Fecha del evento (AAAA-MM-DD). */
  fecha: string;
  /** Hora (HH:MM) cuando se conoce; ordena los eventos del mismo día. */
  hora: string;
  titulo: string;
  detalle: string | null;
  /** Etiqueta de estado (ej. «Programada», «Culminado»). */
  estado: string | null;
  /** Aún no ocurre: cita programada o confirmada de hoy en adelante. */
  futuro: boolean;
  /** Color del tipo de cita (solo citas). */
  color: string | null;
  /** Registro original, para editarlo o accionarlo desde la línea de tiempo. */
  origen: Fila | null;
}

const ESTADO_CITA: Record<string, string> = {
  programada: "Programada", confirmada: "Confirmada", llego: "En la clínica", atendida: "Atendida",
  cancelada: "Cancelada", reprogramada: "Reprogramada", no_asistio: "No asistió",
};
const PENDIENTES = new Set(["programada", "confirmada", "llego"]);

/**
 * Reúne en un solo arreglo todo lo que le ocurrió al paciente: lo ya cargado en la parte clínica
 * más sus citas, pagos y archivos. Una sola consulta por cada tabla nueva (sin sondeos).
 */
export async function cargarSeguimiento(pacienteId: string, clinica: DatosClinicos, incluirPagos: boolean): Promise<Evento[]> {
  const supabase = await createClient();
  const hoy = new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10); // hora de Perú (UTC-5)

  const [{ data: citas }, { data: archivos }, pagos] = await Promise.all([
    supabase.from("citas")
      .select("id, fecha, hora_inicio, duracion_min, motivo, estado, tipo, tipo_info:tipos_cita ( nombre, color )")
      .eq("paciente_id", pacienteId).order("fecha", { ascending: false }),
    supabase.from("archivos_paciente").select("id, nombre, descripcion, mime, atencion_id, created_at").eq("paciente_id", pacienteId),
    incluirPagos
      ? supabase.from("pagos").select("id, monto, fecha, medio_pago, observacion, anulado, created_at").eq("paciente_id", pacienteId)
      : Promise.resolve({ data: [] as Fila[] }),
  ]);

  const ev: Evento[] = [];
  const atencionDeCita = new Set(clinica.atenciones.map((a) => a.cita_id).filter(Boolean));

  for (const c of (citas ?? []) as Fila[]) {
    // La cita atendida ya se ve como atención: no se duplica
    if (atencionDeCita.has(c.id)) continue;
    const info = Array.isArray(c.tipo_info) ? c.tipo_info[0] : c.tipo_info;
    ev.push({
      id: `cita-${c.id}`, clave: "cita", fecha: c.fecha, hora: String(c.hora_inicio).slice(0, 5),
      titulo: `${info?.nombre ?? "Cita"}${c.motivo ? ` · ${c.motivo}` : ""}`, detalle: `${c.duracion_min} min`,
      estado: ESTADO_CITA[c.estado] ?? c.estado, futuro: c.fecha >= hoy && PENDIENTES.has(c.estado),
      color: info?.color ?? null, origen: c,
    });
  }

  for (const a of clinica.atenciones) {
    const cita = ((citas ?? []) as Fila[]).find((c) => c.id === a.cita_id);
    const info = cita ? (Array.isArray(cita.tipo_info) ? cita.tipo_info[0] : cita.tipo_info) : null;
    ev.push({
      id: `atencion-${a.id}`, clave: "atencion", fecha: String(a.fecha).slice(0, 10),
      hora: cita ? String(cita.hora_inicio).slice(0, 5) : "12:00",
      titulo: a.motivo_consulta, detalle: [a.examen_clinico, a.observaciones].filter(Boolean).join(" — ") || null,
      estado: info?.nombre ?? null, futuro: false, color: info?.color ?? null,
      // Lo que nació en esta atención: sus archivos (radiografías, escáneres…) y sus exámenes indicados
      origen: {
        ...a,
        archivos: ((archivos ?? []) as Fila[]).filter((f) => f.atencion_id === a.id),
        examenes: clinica.examenes.filter((x) => x.atencion_id === a.id),
      },
    });
  }

  for (const e of clinica.episodios) {
    for (const d of e.plan?.detalle ?? []) {
      if (d.estado !== "culminado" || !d.fecha_culminacion) continue;
      ev.push({
        id: `proc-${d.id}`, clave: "procedimiento", fecha: d.fecha_culminacion, hora: "12:01",
        titulo: `${d.procedimiento}${d.pieza_fdi ? ` · pieza ${d.pieza_fdi}` : ""}`, detalle: null,
        estado: "Culminado", futuro: false, color: null, origen: d,
      });
    }
  }

  for (const r of clinica.recetas) {
    ev.push({
      id: `receta-${r.id}`, clave: "receta", fecha: String(r.fecha).slice(0, 10), hora: "12:02",
      titulo: `Receta: ${(r.receta_detalle ?? []).map((i: Fila) => i.medicamento).join(", ") || "sin medicamentos"}`,
      detalle: r.indicaciones_generales ?? null, estado: null, futuro: false, color: null, origen: r,
    });
  }

  for (const x of clinica.examenes) {
    ev.push({
      id: `examen-${x.id}`, clave: "examen", fecha: String(x.fecha_indicacion).slice(0, 10), hora: "12:03",
      titulo: x.descripcion, detalle: x.informe ?? null, estado: x.estado === "informado" ? "Informado" : x.estado === "realizado" ? "Realizado" : "Indicado",
      futuro: false, color: null, origen: x,
    });
  }

  for (const p of (pagos.data ?? []) as Fila[]) {
    ev.push({
      id: `pago-${p.id}`, clave: "pago", fecha: p.fecha, hora: "18:30",
      titulo: `Pago de S/ ${Number(p.monto).toFixed(2)}`, detalle: p.observacion ?? null,
      estado: p.anulado ? "Anulado" : null, futuro: false, color: null, origen: p,
    });
  }

  for (const f of (archivos ?? []) as Fila[]) {
    if (f.atencion_id) continue; // ya se muestra dentro de su atención
    ev.push({
      id: `archivo-${f.id}`, clave: "archivo", fecha: String(f.created_at).slice(0, 10), hora: "17:30",
      titulo: f.descripcion || f.nombre, detalle: f.descripcion ? f.nombre : null, estado: null, futuro: false, color: null, origen: f,
    });
  }

  // Futuras primero (la más cercana arriba), después lo ocurrido de más reciente a más antiguo
  const clave = (e: Evento) => `${e.fecha}T${e.hora}`;
  const futuras = ev.filter((e) => e.futuro).sort((a, b) => clave(a).localeCompare(clave(b)));
  const pasadas = ev.filter((e) => !e.futuro).sort((a, b) => clave(b).localeCompare(clave(a)));
  return [...futuras, ...pasadas];
}
