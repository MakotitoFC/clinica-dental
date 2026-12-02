import "server-only";
import { createClient } from "@/lib/supabase/server";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Fila = Record<string, any>;

export interface DatosClinicos {
  episodios: Fila[]; //   cada uno con sus atenciones (+diagnósticos) y su plan (+detalle)
  atenciones: Fila[]; //  aplanadas, más recientes primero (para elegir al crear receta / examen)
  recetas: Fila[];
  examenes: Fila[];
  /** Catálogo de tratamientos activos (para completar nombre y costo al agregar procedimientos). */
  tratamientos: { id: string; nombre: string; precio: number }[];
}

export async function cargarClinica(pacienteId: string): Promise<DatosClinicos> {
  const supabase = await createClient();

  const { data: eps } = await supabase
    .from("episodios_tratamiento")
    .select(`id, estado, fecha_inicio, fecha_cierre, created_at,
      atenciones ( id, cita_id, fecha, motivo_consulta, enfermedad_actual, examen_clinico, observaciones,
        odontologo:perfiles!atenciones_odontologo_id_fkey ( nombres, apellidos ),
        diagnosticos ( id, pieza_fdi, cie10, descripcion, tipo, created_at ) ),
      planes_tratamiento ( id, estado, fecha, observaciones, es_ortodoncia, mensualidad, fase,
        plan_tratamiento_detalle ( id, diagnostico_id, procedimiento, pieza_fdi, superficies, costo, estado, fecha_culminacion, created_at ) )`)
    .eq("paciente_id", pacienteId)
    .order("created_at", { ascending: false });

  const episodios: Fila[] = ((eps ?? []) as Fila[]).map((e): Fila => {
    // planes_tratamiento.episodio_id es único: PostgREST lo devuelve como objeto (o null), no como arreglo
    const plan = Array.isArray(e.planes_tratamiento) ? e.planes_tratamiento[0] ?? null : e.planes_tratamiento ?? null;
    return {
      ...e,
      atenciones: [...(e.atenciones ?? [])].sort((a: Fila, b: Fila) => b.fecha.localeCompare(a.fecha)),
      plan: plan
        ? { ...plan, detalle: [...(plan.plan_tratamiento_detalle ?? [])].sort((a: Fila, b: Fila) => a.created_at.localeCompare(b.created_at)) }
        : null,
    };
  });
  const atenciones = episodios
    .flatMap((e) => e.atenciones.map((a: Fila) => ({ ...a, episodio_id: e.id, episodio_estado: e.estado })))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const idsAtencion = atenciones.map((a) => a.id);

  const [{ data: rec }, { data: exa }] =
    idsAtencion.length === 0
      ? [{ data: [] }, { data: [] }]
      : await Promise.all([
          supabase
            .from("recetas")
            .select("id, atencion_id, fecha, indicaciones_generales, receta_detalle ( id, medicamento, dosis, frecuencia, duracion, indicaciones )")
            .in("atencion_id", idsAtencion)
            .order("created_at", { ascending: false }),
          supabase
            .from("examenes_auxiliares")
            .select("id, atencion_id, tipo, descripcion, estado, fecha_indicacion, archivo_path, archivo_nombre, informe, examen_auxiliar_piezas ( pieza_fdi )")
            .in("atencion_id", idsAtencion)
            .order("created_at", { ascending: false }),
        ]);

  // Resultados de los exámenes: archivos del paciente vinculados al examen (si falta la migración 015, simplemente no hay)
  const { data: arch } = await supabase.from("archivos_paciente").select("id, nombre, descripcion, mime, examen_id").eq("paciente_id", pacienteId).not("examen_id", "is", null);
  const archivosDe = new Map<string, Fila[]>();
  for (const f of (arch ?? []) as Fila[]) archivosDe.set(f.examen_id, [...(archivosDe.get(f.examen_id) ?? []), f]);

  const { data: trat } = await supabase.from("tratamientos").select("id, nombre, precio").eq("activo", true).order("nombre");
  const tratamientos = (trat ?? []).map((t) => ({ id: t.id, nombre: t.nombre, precio: Number(t.precio) }));

  return { episodios, atenciones, recetas: (rec ?? []) as Fila[], examenes: ((exa ?? []) as Fila[]).map((x) => ({ ...x, archivos: archivosDe.get(x.id) ?? [] })), tratamientos };
}
