"use client";

import { FileText, Plus, Printer } from "lucide-react";
import { useState } from "react";
import { Modal } from "@/components/Modal";
import { VisorDocumento } from "@/components/documentos/VisorDocumento";
import { IconoFila } from "@/components/ui/Tabla";
import { Select } from "@/components/ui/Select";
import { formatearFecha } from "@/lib/formato";
import { crearReceta } from "./actions";
import type { Fila } from "./datos";
import { Aviso, Encabezado, FiltroFechas, PieModal, Vacio, diaDe, botonBorde, botonPrimario, etiqueta, input, tarjetaRegistro, useAccion } from "./ui";

const vacio = () => ({ medicamento: "", dosis: "", frecuencia: "", duracion: "", indicaciones: "" });

export function ModalReceta({ pacienteId, atenciones, atencionInicial, onCerrar }: { pacienteId: string; atenciones: Fila[]; atencionInicial?: string; onCerrar: () => void }) {
  const { pendiente, aviso, ejecutar } = useAccion();
  const [atencion, setAtencion] = useState(atencionInicial ?? atenciones[0]?.id ?? "");
  const [generales, setGenerales] = useState("");
  const [items, setItems] = useState([vacio()]);
  const cambiar = (i: number, campo: keyof ReturnType<typeof vacio>, v: string) =>
    setItems(items.map((it, k) => (k === i ? { ...it, [campo]: v } : it)));

  return (
    <Modal titulo="Nueva receta" ancho="max-w-2xl" onCerrar={onCerrar}>
      <div className="space-y-4">
        <div>
          <span className={etiqueta}>Atención</span>
          <Select className="mt-1.5" value={atencion} onChange={setAtencion}
            opciones={atenciones.map((a) => ({ value: a.id, label: `${formatearFecha(a.fecha)} · ${a.motivo_consulta}` }))} />
        </div>

        {items.map((it, i) => (
          <fieldset key={i} className="grid gap-x-3 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <legend className="px-1 text-[11.5px] font-semibold text-slate-500">Medicamento {i + 1}</legend>
            <input aria-label="Medicamento" placeholder="Medicamento" className={`${input} sm:col-span-2`} value={it.medicamento} onChange={(e) => cambiar(i, "medicamento", e.target.value)} />
            <input aria-label="Dosis" placeholder="Dosis (ej. 1 tableta)" className={input} value={it.dosis} onChange={(e) => cambiar(i, "dosis", e.target.value)} />
            <input aria-label="Frecuencia" placeholder="Frecuencia (ej. cada 8 horas)" className={input} value={it.frecuencia} onChange={(e) => cambiar(i, "frecuencia", e.target.value)} />
            <input aria-label="Duración" placeholder="Duración (ej. 3 días)" className={input} value={it.duracion} onChange={(e) => cambiar(i, "duracion", e.target.value)} />
            <input aria-label="Indicaciones" placeholder="Indicaciones (opcional)" className={input} value={it.indicaciones} onChange={(e) => cambiar(i, "indicaciones", e.target.value)} />
            {items.length > 1 && (
              <button type="button" className="mt-2 text-left text-[12px] font-semibold text-red-600 hover:underline" onClick={() => setItems(items.filter((_, k) => k !== i))}>
                Quitar medicamento
              </button>
            )}
          </fieldset>
        ))}
        <button type="button" className={botonBorde} onClick={() => setItems([...items, vacio()])}><Plus size={15} /> Agregar medicamento</button>

        <label className={etiqueta}>Indicaciones generales
          <textarea className={input} rows={2} value={generales} onChange={(e) => setGenerales(e.target.value)} />
        </label>
        <Aviso aviso={aviso} />
        <PieModal onCerrar={onCerrar}>
          <button disabled={pendiente || !atencion} className={botonPrimario}
            onClick={() => ejecutar(() => crearReceta(pacienteId, { atencion_id: atencion, indicaciones_generales: generales, items }), undefined, onCerrar)}>
            {pendiente ? "Guardando…" : "Guardar receta"}
          </button>
        </PieModal>
      </div>
    </Modal>
  );
}

export function PestanaRecetas({ pacienteId, atenciones, recetas }: { pacienteId: string; atenciones: Fila[]; recetas: Fila[] }) {
  const [nueva, setNueva] = useState(false);
  const [fecha, setFecha] = useState("");
  const visibles = fecha ? recetas.filter((r) => diaDe(r.fecha) === fecha) : recetas;

  return (
    <div className="space-y-4">
      <Encabezado titulo="Recetas" descripcion="Recetas emitidas; cada una se vincula a una atención."
        accion={<button disabled={atenciones.length === 0} className={botonPrimario} onClick={() => setNueva(true)}><Plus size={16} /> Nueva receta</button>} />
      {atenciones.length === 0 && (
        <p className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-[12.5px] text-slate-600">Registre primero una atención (pestaña Atenciones): la receta se vincula a ella.</p>
      )}

      <FiltroFechas fechas={recetas.map((r) => r.fecha)} valor={fecha} onChange={setFecha} />
      {recetas.length === 0 && atenciones.length > 0 && <Vacio>Aún no hay recetas emitidas.</Vacio>}
      <div className="grid items-start gap-4 lg:grid-cols-2 max-h-[calc(100dvh-19rem)] min-h-64 overflow-y-auto overscroll-contain pr-1">
      {visibles.map((r) => (
        <article key={r.id} className={tarjetaRegistro}>
          <header className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <IconoFila><FileText size={18} /></IconoFila>
              <p className="text-[14px] font-bold text-slate-900">Receta del {formatearFecha(r.fecha)}</p>
            </div>
            <VisorDocumento href={`/pacientes/${pacienteId}/recetas/${r.id}`} titulo="Receta" ancho="max-w-6xl" className={botonBorde}>
              <Printer size={15} /> Ver / imprimir
            </VisorDocumento>
          </header>
          <ul className="divide-y divide-slate-100">
            {r.receta_detalle.map((d: Fila) => (
              <li key={d.id} className="py-2 text-[13px] text-slate-700">
                <b className="text-slate-900">{d.medicamento}</b> — {d.dosis}, {d.frecuencia}, {d.duracion}{d.indicaciones ? `. ${d.indicaciones}` : ""}
              </li>
            ))}
          </ul>
        </article>
      ))}
      </div>

      {nueva && <ModalReceta pacienteId={pacienteId} atenciones={atenciones} onCerrar={() => setNueva(false)} />}
    </div>
  );
}
