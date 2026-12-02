"use client";

import {
  CalendarClock, CheckCircle2, FileImage, FileText, Paperclip, Pencil, Pill, Plus, ScanLine, Stethoscope, Trash2, Wallet, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Modal } from "@/components/Modal";
import { DatePicker } from "@/components/ui/DatePicker";
import { formatearFecha } from "@/lib/formato";
import { ModalSubir } from "../archivos/PestanaArchivos";
import { VisorArchivo } from "../archivos/VisorArchivo";
import { culminarProcedimiento, configurarOrtodoncia, editarAtencion, eliminarDiagnostico } from "./actions";
import type { Fila } from "./datos";
import { ModalAtencion, ModalDiagnostico } from "./PestanaAtenciones";
import { ModalExamen } from "./PestanaExamenes";
import { ModalReceta } from "./PestanaRecetas";
import type { ClaveEvento, Evento } from "./seguimiento";
import { Aviso, Encabezado, PieModal, Vacio, botonBorde, botonPrimario, etiqueta, input, soles, tarjetaRegistro, useAccion } from "./ui";

const TIPOS: Record<ClaveEvento, { nombre: string; icono: LucideIcon; tono: string }> = {
  cita: { nombre: "Citas", icono: CalendarClock, tono: "bg-sky-50 text-sky-600" },
  atencion: { nombre: "Atenciones", icono: Stethoscope, tono: "bg-marca-50 text-marca-700" },
  procedimiento: { nombre: "Procedimientos", icono: CheckCircle2, tono: "bg-emerald-50 text-emerald-600" },
  pago: { nombre: "Pagos", icono: Wallet, tono: "bg-amber-50 text-amber-600" },
  receta: { nombre: "Recetas", icono: Pill, tono: "bg-violet-50 text-violet-600" },
  examen: { nombre: "Exámenes", icono: ScanLine, tono: "bg-indigo-50 text-indigo-600" },
  archivo: { nombre: "Archivos", icono: Paperclip, tono: "bg-slate-100 text-slate-600" },
};

const SINGULAR: Record<ClaveEvento, string> = { cita: "Cita", atencion: "Atención", procedimiento: "Procedimiento", pago: "Pago", receta: "Receta", examen: "Examen", archivo: "Archivo" };

const mes = (fecha: string) =>
  new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric" }).format(new Date(`${fecha}T12:00:00`));

/** Meses completos entre dos fechas AAAA-MM-DD. */
function mesesEntre(desde: string, hasta: string) {
  const [a1, m1, d1] = desde.split("-").map(Number);
  const [a2, m2, d2] = hasta.split("-").map(Number);
  return Math.max(0, (a2 - a1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
}

function ModalEditarAtencion({ pacienteId, atencion, onCerrar }: { pacienteId: string; atencion: Fila; onCerrar: () => void }) {
  const { pendiente, aviso, ejecutar } = useAccion();
  const [motivo, setMotivo] = useState<string>(atencion.motivo_consulta ?? "");
  const [actual, setActual] = useState<string>(atencion.enfermedad_actual ?? "");
  const [examen, setExamen] = useState<string>(atencion.examen_clinico ?? "");
  const [obs, setObs] = useState<string>(atencion.observaciones ?? "");

  return (
    <Modal titulo="Editar atención" ancho="max-w-xl" onCerrar={onCerrar}>
      <div className="space-y-4">
        <p className="text-[12px] text-slate-500">Atención del {formatearFecha(atencion.fecha)}. Los cambios quedan en la auditoría.</p>
        <label className={etiqueta}>Motivo de consulta
          <input className={input} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} />
        </label>
        <label className={etiqueta}>Enfermedad actual
          <textarea className={input} rows={2} value={actual} onChange={(e) => setActual(e.target.value)} />
        </label>
        <label className={etiqueta}>Examen clínico
          <textarea className={input} rows={2} value={examen} onChange={(e) => setExamen(e.target.value)} />
        </label>
        <label className={etiqueta}>Observaciones (ej. arco colocado, ligaduras, indicaciones)
          <textarea className={input} rows={3} value={obs} onChange={(e) => setObs(e.target.value)} />
        </label>
        <Aviso aviso={aviso} />
        <PieModal onCerrar={onCerrar}>
          <button disabled={pendiente || !motivo.trim()} className={botonPrimario}
            onClick={() => ejecutar(
              () => editarAtencion(pacienteId, atencion.id, { motivo_consulta: motivo, enfermedad_actual: actual, examen_clinico: examen, observaciones: obs }),
              "Atención actualizada.", onCerrar,
            )}>
            {pendiente ? "Guardando…" : "Guardar cambios"}
          </button>
        </PieModal>
      </div>
    </Modal>
  );
}

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{titulo}</p>
      {children}
    </div>
  );
}

/** Contenido de una atención: notas, diagnósticos, exámenes y archivos que nacieron en ella. */
function DetalleAtencion({ a, activa, pendiente, onDiagnostico, onExamen, onReceta, onAdjuntar, onQuitarDx, onVer }: {
  a: Fila; activa: boolean; pendiente: boolean; onDiagnostico: () => void; onExamen: () => void; onReceta: () => void; onAdjuntar: () => void; onQuitarDx: (id: string) => void; onVer: (f: Fila) => void;
}) {
  const notas: [string, string | null][] = [["Enfermedad actual", a.enfermedad_actual], ["Examen clínico", a.examen_clinico], ["Observaciones", a.observaciones]];
  const diagnosticos: Fila[] = a.diagnosticos ?? [];
  const examenes: Fila[] = a.examenes ?? [];
  const archivos: Fila[] = a.archivos ?? [];
  return (
    <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
      {notas.some(([, t]) => t) && (
        <div className="grid gap-3 sm:grid-cols-3">
          {notas.filter(([, t]) => t).map(([t, v]) => <Bloque key={t} titulo={t}><p className="whitespace-pre-wrap text-[12.5px] text-slate-700">{v}</p></Bloque>)}
        </div>
      )}
      {(diagnosticos.length > 0 || activa) && (
        <Bloque titulo="Diagnósticos">
          <ul className="divide-y divide-slate-100">
            {diagnosticos.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-1.5 text-[12.5px] text-slate-800">
                <span>{d.pieza_fdi ? <b className="mr-1.5 font-mono">{d.pieza_fdi}</b> : null}{d.descripcion}{d.cie10 && <span className="ml-1.5 text-slate-400">({d.cie10})</span>}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600">{d.tipo === "definitivo" ? "Definitivo" : "Presuntivo"}</span>
                  {activa && <button aria-label="Quitar diagnóstico" disabled={pendiente} onClick={() => onQuitarDx(d.id)} className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={14} /></button>}
                </span>
              </li>
            ))}
          </ul>
          {activa && <button className="mt-1 text-[12px] font-semibold text-marca-700 hover:underline" onClick={onDiagnostico}>+ Agregar diagnóstico</button>}
        </Bloque>
      )}
      {examenes.length > 0 && (
        <Bloque titulo="Exámenes indicados">
          <ul className="space-y-0.5 text-[12.5px] text-slate-700">
            {examenes.map((x) => (
              <li key={x.id}><b>{x.descripcion}</b> · {x.estado === "informado" ? "informado" : x.estado === "realizado" ? "realizado" : "indicado"}{x.informe ? ` — ${x.informe}` : ""}</li>
            ))}
          </ul>
        </Bloque>
      )}
      {activa && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onExamen} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px] font-semibold text-slate-600 hover:bg-slate-50"><ScanLine size={13} /> Indicar examen</button>
          <button type="button" onClick={onReceta} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px] font-semibold text-slate-600 hover:bg-slate-50"><Pill size={13} /> Recetar</button>
        </div>
      )}
      <Bloque titulo="Archivos de esta atención">
        <div className="flex flex-wrap items-center gap-2">
          {archivos.map((f) => (
            <button key={f.id} type="button" onClick={() => onVer(f)} title={f.descripcion ?? f.nombre}
              className="inline-flex max-w-[16rem] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] font-semibold text-slate-700 hover:border-marca-300 hover:bg-marca-50">
              {f.mime === "application/pdf" ? <FileText size={14} /> : <FileImage size={14} />}
              <span className="truncate">{f.descripcion || f.nombre}</span>
            </button>
          ))}
          {archivos.length === 0 && <span className="text-[12px] text-slate-400">Sin archivos vinculados.</span>}
          <button type="button" onClick={onAdjuntar} className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-[12px] font-semibold text-slate-600 hover:bg-slate-50">
            <Paperclip size={13} /> Adjuntar radiografía, escáner o foto
          </button>
        </div>
      </Bloque>
    </div>
  );
}

export function PestanaSeguimiento({ pacienteId, eventos, episodios, atenciones }: { pacienteId: string; eventos: Evento[]; episodios: Fila[]; atenciones: Fila[] }) {
  const activo = episodios.find((e) => e.estado === "activo") ?? null;
  const plan: Fila | null = activo?.plan ?? null;
  const { pendiente, aviso, ejecutar } = useAccion();
  const [filtro, setFiltro] = useState<ClaveEvento | "">("");
  const [dia, setDia] = useState("");
  const [nueva, setNueva] = useState(false);
  const [editando, setEditando] = useState<Fila | null>(null);
  const [diagnosticoDe, setDiagnosticoDe] = useState<string | null>(null);
  const [adjuntarA, setAdjuntarA] = useState<string | null>(null);
  const [examenDe, setExamenDe] = useState<string | null>(null);
  const [recetaDe, setRecetaDe] = useState<string | null>(null);
  const [viendo, setViendo] = useState<Fila | null>(null);

  const hoy = new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
  const visibles = eventos.filter((e) => (!filtro || e.clave === filtro) && (!dia || e.fecha === dia));
  const grupos = useMemo(() => {
    const m = new Map<string, Evento[]>();
    for (const e of visibles) {
      const k = e.futuro ? "Próximas citas" : mes(e.fecha);
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return [...m];
  }, [visibles]);

  const conteo = (c: ClaveEvento) => eventos.filter((e) => e.clave === c).length;
  const detalle: Fila[] = plan?.detalle ?? [];
  const pendientes = detalle.filter((d) => d.estado === "pendiente");
  const culminados = detalle.filter((d) => d.estado === "culminado").length;
  const proxima = eventos.filter((e) => e.futuro && e.clave === "cita").at(-1) ?? null;
  const pagado = eventos.filter((e) => e.clave === "pago" && !e.estado).reduce((t, e) => t + Number(e.origen?.monto ?? 0), 0);
  const presupuesto = detalle.reduce((t, d) => t + Number(d.costo), 0);

  return (
    <div className="space-y-4">
      <Encabezado titulo="Seguimiento del tratamiento" descripcion="Todo lo que ocurre con el paciente, en orden de fechas. Edite las atenciones y marque los avances desde aquí."
        accion={activo && (
          <button className={botonPrimario} onClick={() => setNueva(true)}><Plus size={16} /> Nueva atención</button>
        )} />
      <Aviso aviso={aviso} />

      {activo && (
        <section className={`${tarjetaRegistro} space-y-4`}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Tiempo de tratamiento", `${mesesEntre(String(activo.fecha_inicio).slice(0, 10), hoy)} meses`, `Desde el ${formatearFecha(activo.fecha_inicio)}`],
              ["Procedimientos", `${culminados} de ${detalle.length}`, "culminados del plan"],
              ["Próxima cita", proxima ? formatearFecha(proxima.fecha) : "Sin programar", proxima ? `${proxima.hora} h` : "Agéndela en Citas"],
              ["Cobrado", soles(pagado), presupuesto ? `de ${soles(presupuesto)} presupuestados` : "sin presupuesto"],
            ].map(([t, v, s]) => (
              <div key={t} className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-[11.5px] text-slate-500">{t}</p>
                <p className="mt-1 text-[15px] font-bold text-slate-900">{v}</p>
                <p className="text-[11.5px] text-slate-400">{s}</p>
              </div>
            ))}
          </div>

          {plan?.es_ortodoncia && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
              <p className="text-[13px] text-slate-700">
                Ortodoncia · fase de <b>{plan.fase === "retencion" ? "retención" : "tratamiento"}</b>
                {plan.mensualidad ? <> · mensualidad referencial <b>{soles(plan.mensualidad)}</b></> : null}
              </p>
              <button disabled={pendiente} className={botonBorde}
                onClick={() => ejecutar(
                  () => configurarOrtodoncia(pacienteId, plan.id, { es_ortodoncia: true, mensualidad: plan.mensualidad ? Number(plan.mensualidad) : null, fase: plan.fase === "retencion" ? "tratamiento" : "retencion" }),
                  plan.fase === "retencion" ? "Vuelve a la fase de tratamiento." : "Paciente en fase de retención.",
                )}>
                {plan.fase === "retencion" ? "Volver a tratamiento" : "Pasar a retención"}
              </button>
            </div>
          )}

          {pendientes.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Pendientes del plan</p>
              <ul className="divide-y divide-slate-100">
                {pendientes.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 text-[13px] text-slate-800">
                      {d.procedimiento}{d.pieza_fdi ? ` · pieza ${d.pieza_fdi}` : ""}
                      <span className="ml-2 text-slate-400">{soles(d.costo)}</span>
                    </span>
                    <button disabled={pendiente} className={botonBorde} onClick={() => ejecutar(() => culminarProcedimiento(pacienteId, d.id), "Procedimiento culminado.")}>
                      <CheckCircle2 size={15} /> Marcar culminado
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtros de la línea de tiempo">
        <DatePicker className="mr-1 w-44" compacto limpiable ariaLabel="Fecha" placeholder="Fecha" value={dia} onChange={setDia}
          min={eventos.reduce((m, e) => (e.fecha < m ? e.fecha : m), eventos[0]?.fecha ?? "")} max={eventos.reduce((m, e) => (e.fecha > m ? e.fecha : m), eventos[0]?.fecha ?? "")} />
        {([["", "Todo", eventos.length], ...(Object.keys(TIPOS) as ClaveEvento[]).filter(conteo).map((c) => [c, TIPOS[c].nombre, conteo(c)])] as [ClaveEvento | "", string, number][]).map(([c, nombre, n]) => (
          <button key={c || "todo"} type="button" aria-pressed={filtro === c} onClick={() => setFiltro(c)}
            className={`rounded-full border px-3 py-1 text-[12px] font-semibold ${filtro === c ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>
            {nombre} <span className="opacity-70">{n}</span>
          </button>
        ))}
      </div>

      {visibles.length === 0 && <Vacio>Aún no hay movimientos para mostrar.</Vacio>}

      <div className="max-h-[calc(100dvh-21rem)] min-h-64 space-y-4 overflow-y-auto overscroll-contain py-1 pl-10 pr-1">
      {grupos.map(([titulo, lista]) => (
        <section key={titulo}>
          <h3 className="mb-2 text-[12px] font-bold uppercase tracking-wide text-slate-400">{titulo}</h3>
          <ol className="relative space-y-3 border-l-2 border-slate-200 pl-6">
            {lista.map((e) => {
              const { icono: Icono, tono } = TIPOS[e.clave];
              const editable = e.clave === "atencion" && episodios.find((x) => x.atenciones.some((a: Fila) => a.id === e.origen?.id))?.estado === "activo";
              return (
                <li key={e.id} className="relative">
                  <span className={`absolute -left-[2.2rem] top-3 flex h-7 w-7 items-center justify-center rounded-full ring-4 ring-slate-50 ${tono}`}
                    style={e.color ? { backgroundColor: `${e.color}1f`, color: e.color } : undefined}><Icono size={14} /></span>
                  <article className={`${tarjetaRegistro} ${e.futuro ? "border-dashed border-sky-300" : ""} !p-3.5`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold text-slate-900">{e.titulo}</p>
                        <p className="text-[12px] text-slate-500">
                          {formatearFecha(e.fecha)}{e.clave === "cita" || (e.clave === "atencion" && e.hora !== "12:00") ? ` · ${e.hora} h` : ""} · {SINGULAR[e.clave]}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {e.estado && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">{e.estado}</span>}
                        {editable && (
                          <button aria-label="Editar atención" title="Editar atención" onClick={() => setEditando(e.origen)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil size={15} /></button>
                        )}
                        {e.clave === "cita" && e.futuro && (
                          <Link href="/citas" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Gestionar en el calendario" aria-label="Abrir calendario"><FileText size={15} /></Link>
                        )}
                      </div>
                    </div>
                    {e.clave === "atencion" && e.origen ? (
                      <DetalleAtencion a={e.origen} activa={!!editable} pendiente={pendiente}
                        onDiagnostico={() => setDiagnosticoDe(e.origen!.id)} onExamen={() => setExamenDe(e.origen!.id)} onReceta={() => setRecetaDe(e.origen!.id)} onAdjuntar={() => setAdjuntarA(e.origen!.id)}
                        onQuitarDx={(id) => ejecutar(() => eliminarDiagnostico(pacienteId, id))} onVer={setViendo} />
                    ) : e.detalle && <p className="mt-1.5 whitespace-pre-wrap text-[12.5px] text-slate-600">{e.detalle}</p>}
                  </article>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      </div>

      {nueva && activo && <ModalAtencion pacienteId={pacienteId} episodioId={activo.id} onCerrar={() => setNueva(false)} />}
      {examenDe && <ModalExamen pacienteId={pacienteId} atenciones={atenciones} atencionInicial={examenDe} onCerrar={() => setExamenDe(null)} />}
      {recetaDe && <ModalReceta pacienteId={pacienteId} atenciones={atenciones} atencionInicial={recetaDe} onCerrar={() => setRecetaDe(null)} />}
      {diagnosticoDe && <ModalDiagnostico pacienteId={pacienteId} atencionId={diagnosticoDe} onCerrar={() => setDiagnosticoDe(null)} />}
      {adjuntarA && <ModalSubir pacienteId={pacienteId} atencionInicial={adjuntarA} onCerrar={() => setAdjuntarA(null)} />}
      {viendo && <VisorArchivo id={viendo.id} nombre={viendo.nombre} mime={viendo.mime} puedeAnotar onCerrar={() => setViendo(null)} />}
      {editando && <ModalEditarAtencion pacienteId={pacienteId} atencion={editando} onCerrar={() => setEditando(null)} />}
    </div>
  );
}
