import "server-only";
import type { EpisodioFila, HallazgoFila, OdontogramaFila, ProcedimientoCulminado } from "@/lib/odontograma/tipos";
import { createClient } from "@/lib/supabase/server";

type Fila = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const nombre = (p: Fila | null) => (p ? `${p.nombres} ${p.apellidos}`.trim() : "—");

function mapHallazgo(h: Fila): HallazgoFila {
  return {
    id: h.id, odontograma_id: h.odontograma_id, pieza_fdi: h.pieza_fdi, pieza_fdi_fin: h.pieza_fdi_fin,
    superficies: h.superficies ?? [], zona: h.zona, codigo_nts: h.codigo_nts, estado: h.estado, color: h.color,
    descripcion: h.descripcion, plan_detalle_id: h.plan_detalle_id, fecha: h.fecha,
    autor: nombre(h.autor), procedimiento: h.plan_detalle?.procedimiento ?? null,
  };
}

function mapOdonto(o: Fila | undefined): OdontogramaFila | null {
  if (!o) return null;
  return {
    id: o.id, tipo: o.tipo, estado: o.estado, firmado_por_nombre: o.firmante ? nombre(o.firmante) : null,
    firmado_en: o.firmado_en, especificaciones: o.especificaciones, observaciones: o.observaciones,
    hallazgos: ((o.odontograma_hallazgos ?? []) as Fila[]).map(mapHallazgo)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.pieza_fdi - b.pieza_fdi),
  };
}

export async function cargarOdontogramas(pacienteId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("episodios_tratamiento")
    .select(`id, estado, fecha_inicio, fecha_cierre, created_at,
      odontogramas ( id, tipo, estado, firmado_en, especificaciones, observaciones,
        firmante:perfiles!odontogramas_firmado_por_fkey ( nombres, apellidos ),
        odontograma_hallazgos ( *, autor:perfiles!odontograma_hallazgos_autor_id_fkey ( nombres, apellidos ),
          plan_detalle:plan_tratamiento_detalle ( procedimiento ) ) )`)
    .eq("paciente_id", pacienteId)
    .order("created_at", { ascending: false });

  const episodios: EpisodioFila[] = ((data ?? []) as Fila[]).map((e) => ({
    id: e.id, estado: e.estado, fecha_inicio: e.fecha_inicio, fecha_cierre: e.fecha_cierre,
    inicial: mapOdonto(e.odontogramas.find((o: Fila) => o.tipo === "inicial")),
    evolucion: mapOdonto(e.odontogramas.find((o: Fila) => o.tipo === "evolucion")),
  }));

  // Procedimientos ya culminados del plan del episodio activo (alimentan el odontograma de evolución)
  const activo = episodios.find((e) => e.estado === "activo");
  let procedimientos: ProcedimientoCulminado[] = [];
  if (activo) {
    const { data: det } = await supabase
      .from("plan_tratamiento_detalle")
      .select("id, procedimiento, pieza_fdi, superficies, planes_tratamiento!inner(episodio_id)")
      .eq("estado", "culminado")
      .eq("planes_tratamiento.episodio_id", activo.id);
    procedimientos = ((det ?? []) as Fila[]).map((d) => ({
      id: d.id, procedimiento: d.procedimiento, pieza_fdi: d.pieza_fdi, superficies: d.superficies ?? [],
    }));
  }
  return { episodios, procedimientos };
}
