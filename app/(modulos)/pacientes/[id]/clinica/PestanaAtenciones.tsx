"use client";

import { Plus, Stethoscope, Trash2 } from "lucide-react";
import { useState } from "react";
import { Modal } from "@/components/Modal";
import { IconoFila, Pildora } from "@/components/ui/Tabla";
import { formatearFecha } from "@/lib/formato";
import { iniciarEpisodio } from "../odontograma/actions";
import { agregarDiagnostico, crearAtencion, eliminarDiagnostico } from "./actions";
import type { Fila } from "./datos";
import { Aviso, Encabezado, FiltroFechas, PieModal, SelectPieza, Vacio, botonBorde, botonPrimario, etiqueta, input, tarjetaRegistro, useAccion, diaDe } from "./ui";

export function ModalDiagnostico({ pacienteId, atencionId, onCerrar }: { pacienteId: string; atencionId: string; onCerrar: () => void }) {
  const { pendiente, aviso, ejecutar } = useAccion();
  const [pieza, setPieza] = useState<number | null>(null);
  const [cie10, setCie10] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [tipo, setTipo] = useState<"presuntivo" | "definitivo">("presuntivo");

  return (
    <Modal titulo="Agregar diagnóstico" onCerrar={onCerrar}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div><span className={etiqueta}>Pieza</span><SelectPieza valor={pieza} onChange={setPieza} /></div>
          <label className={etiqueta}>CIE-10 (opcional)
            <input className={input} value={cie10} onChange={(e) => setCie10(e.target.value)} placeholder="K02.1" maxLength={8} />
          </label>
        </div>
        <label className={etiqueta}>Descripción
          <input className={input} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} maxLength={500} />
        </label>
        <fieldset>
          <legend className={etiqueta}>Tipo</legend>
          <div className="mt-1.5 flex gap-2">
            {(["presuntivo", "definitivo"] as const).map((t) => (
              <button key={t} type="button" aria-pressed={tipo === t} onClick={() => setTipo(t)}
                className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold ${tipo === t ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>
                {t === "presuntivo" ? "Presuntivo" : "Definitivo"}
              </button>
            ))}
          </div>
        </fieldset>
        <Aviso aviso={aviso} />
        <PieModal onCerrar={onCerrar}>
          <button disabled={pendiente || !descripcion.trim()} className={botonPrimario}
            onClick={() => ejecutar(
              () => agregarDiagnostico(pacienteId, { atencion_id: atencionId, pieza_fdi: pieza, cie10, descripcion, tipo }),
              undefined, onCerrar,
            )}>
            {pendiente ? "Guardando…" : "Guardar diagnóstico"}
          </button>
        </PieModal>
      </div>
    </Modal>
  );
}

export function ModalAtencion({ pacienteId, episodioId, onCerrar }: { pacienteId: string; episodioId: string; onCerrar: () => void }) {
  const { pendiente, aviso, ejecutar } = useAccion();
  const [motivo, setMotivo] = useState("");
  const [actual, setActual] = useState("");
  const [examen, setExamen] = useState("");
  const [obs, setObs] = useState("");

  return (
    <Modal titulo="Nueva atención" ancho="max-w-xl" onCerrar={onCerrar}>
      <div className="space-y-4">
        <label className={etiqueta}>Motivo de consulta
          <input className={input} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} />
        </label>
        <label className={etiqueta}>Enfermedad actual
          <textarea className={input} rows={2} value={actual} onChange={(e) => setActual(e.target.value)} />
        </label>
        <label className={etiqueta}>Examen clínico
          <textarea className={input} rows={2} value={examen} onChange={(e) => setExamen(e.target.value)} />
        </label>
        <label className={etiqueta}>Observaciones
          <textarea className={input} rows={2} value={obs} onChange={(e) => setObs(e.target.value)} />
        </label>
        <Aviso aviso={aviso} />
        <PieModal onCerrar={onCerrar}>
          <button disabled={pendiente || !motivo.trim()} className={botonPrimario}
            onClick={() => ejecutar(
              () => crearAtencion(pacienteId, { episodio_id: episodioId, motivo_consulta: motivo, enfermedad_actual: actual, examen_clinico: examen, observaciones: obs }),
              undefined, onCerrar,
            )}>
            {pendiente ? "Guardando…" : "Registrar atención"}
          </button>
        </PieModal>
      </div>
    </Modal>
  );
}

function Dato({ titulo, texto }: { titulo: string; texto: string | null }) {
  if (!texto) return null;
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{titulo}</p>
      <p className="whitespace-pre-wrap text-[13px] text-slate-800">{texto}</p>
    </div>
  );
}

export function PestanaAtenciones({ pacienteId, episodios }: { pacienteId: string; episodios: Fila[] }) {
  const activo = episodios.find((e) => e.estado === "activo");
  const { pendiente, aviso, ejecutar } = useAccion();
  const [nueva, setNueva] = useState(false);
  const [diagnosticoDe, setDiagnosticoDe] = useState<string | null>(null);
  const [fecha, setFecha] = useState("");
  const todas = episodios.flatMap((e) => e.atenciones.map((a: Fila) => ({ ...a, episodio: e })));
  const atenciones = fecha ? todas.filter((a) => diaDe(a.fecha) === fecha) : todas;

  return (
    <div className="space-y-4">
      <Encabezado titulo="Atenciones" descripcion="Historial de consultas y diagnósticos del paciente."
        accion={activo
          ? <button className={botonPrimario} onClick={() => setNueva(true)}><Plus size={16} /> Nueva atención</button>
          : <button disabled={pendiente} className={botonPrimario} onClick={() => ejecutar(() => iniciarEpisodio(pacienteId), "Episodio iniciado.")}><Plus size={16} /> Iniciar episodio de tratamiento</button>} />
      {!activo && <p className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-[12.5px] text-slate-600">Para registrar una atención se necesita un episodio de tratamiento activo.</p>}
      <Aviso aviso={aviso} />

      <FiltroFechas fechas={todas.map((a) => a.fecha)} valor={fecha} onChange={setFecha} />
      {atenciones.length === 0 && <Vacio>Aún no hay atenciones registradas.</Vacio>}
      {atenciones.map((a) => (
        <article key={a.id} className={`${tarjetaRegistro} space-y-4`}>
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <IconoFila><Stethoscope size={18} /></IconoFila>
              <div>
                <p className="text-[14px] font-bold text-slate-900">{a.motivo_consulta}</p>
                <p className="text-[12px] text-slate-500">
                  {formatearFecha(a.fecha)} · {a.odontologo ? `${a.odontologo.nombres} ${a.odontologo.apellidos}` : "—"}
                  {a.episodio.estado === "culminado" && " · episodio culminado"}
                </p>
              </div>
            </div>
            {a.episodio.estado === "activo" && (
              <button className={botonBorde} onClick={() => setDiagnosticoDe(a.id)}><Plus size={15} /> Diagnóstico</button>
            )}
          </header>

          <div className="grid gap-4 sm:grid-cols-3">
            <Dato titulo="Enfermedad actual" texto={a.enfermedad_actual} />
            <Dato titulo="Examen clínico" texto={a.examen_clinico} />
            <Dato titulo="Observaciones" texto={a.observaciones} />
          </div>

          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Diagnósticos</p>
            {a.diagnosticos.length === 0 ? (
              <p className="text-[13px] text-slate-400">Sin diagnósticos.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {a.diagnosticos.map((d: Fila) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 text-[13px] text-slate-800">
                      {d.pieza_fdi ? <b className="mr-1.5 font-mono">{d.pieza_fdi}</b> : null}{d.descripcion}
                      {d.cie10 && <span className="ml-1.5 text-slate-400">({d.cie10})</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Pildora tono={d.tipo === "definitivo" ? "verde" : "ambar"}>{d.tipo === "definitivo" ? "Definitivo" : "Presuntivo"}</Pildora>
                      {a.episodio.estado === "activo" && (
                        <button aria-label="Quitar diagnóstico" disabled={pendiente} onClick={() => ejecutar(() => eliminarDiagnostico(pacienteId, d.id))}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </article>
      ))}

      {nueva && activo && <ModalAtencion pacienteId={pacienteId} episodioId={activo.id} onCerrar={() => setNueva(false)} />}
      {diagnosticoDe && <ModalDiagnostico pacienteId={pacienteId} atencionId={diagnosticoDe} onCerrar={() => setDiagnosticoDe(null)} />}
    </div>
  );
}
