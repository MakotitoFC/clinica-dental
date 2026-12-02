"use client";

import { FileImage, FileText, Paperclip, Plus, ScanLine, Upload } from "lucide-react";
import { useState } from "react";
import { Modal } from "@/components/Modal";
import { Select } from "@/components/ui/Select";
import { IconoFila, Pildora } from "@/components/ui/Tabla";
import { formatearFecha } from "@/lib/formato";
import { ModalSubir } from "../archivos/PestanaArchivos";
import { VisorArchivo } from "../archivos/VisorArchivo";
import { cambiarEstadoExamen, crearExamen, urlArchivoExamen } from "./actions";
import type { Fila } from "./datos";
import { Aviso, Encabezado, FiltroFechas, PieModal, SelectorPiezas, Vacio, botonBorde, botonPrimario, etiqueta, input, tarjetaRegistro, useAccion, diaDe } from "./ui";

const ESTADOS_EXAMEN = [{ value: "indicado", label: "Indicado" }, { value: "realizado", label: "Realizado" }, { value: "informado", label: "Informado" }];
const TIPOS = { radiografia: "Radiografía", tomografia: "Tomografía", otro: "Otro" } as const;
const TONO_ESTADO = { indicado: "ambar", realizado: "marca", informado: "verde" } as const;

function TarjetaExamen({ pacienteId, examen }: { pacienteId: string; examen: Fila }) {
  const { pendiente, aviso, ejecutar } = useAccion();
  const [subiendo, setSubiendo] = useState(false);
  const [viendo, setViendo] = useState<Fila | null>(null);
  const archivos: Fila[] = examen.archivos ?? [];
  function ver() {
    ejecutar(() => urlArchivoExamen(examen.id), undefined, (r) => {
      if (r.ok && r.url) window.open(r.url, "_blank", "noopener,noreferrer");
    });
  }
  const piezas = examen.examen_auxiliar_piezas.length ? examen.examen_auxiliar_piezas.map((p: Fila) => p.pieza_fdi).sort().join(", ") : "—";

  return (
    <article className={`${tarjetaRegistro} space-y-3`}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-3">
          <IconoFila><ScanLine size={18} /></IconoFila>
          <div>
            <p className="text-[14px] font-bold text-slate-900">{TIPOS[examen.tipo as keyof typeof TIPOS]} · {examen.descripcion}</p>
            <p className="text-[12px] text-slate-500">Indicado el {formatearFecha(examen.fecha_indicacion)} · Piezas: {piezas}</p>
          </div>
        </div>
        <Pildora tono={TONO_ESTADO[examen.estado as keyof typeof TONO_ESTADO] ?? "gris"}>{ESTADOS_EXAMEN.find((e) => e.value === examen.estado)?.label ?? examen.estado}</Pildora>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-[12.5px] text-slate-600">
          <span>Estado</span>
          <Select compacto className="w-36" disabled={pendiente} value={examen.estado} opciones={ESTADOS_EXAMEN}
            onChange={(v) => ejecutar(() => cambiarEstadoExamen(pacienteId, examen.id, v), "Estado actualizado.")} />
        </div>
        {examen.archivo_path && (
          <button className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-marca-700 hover:underline" disabled={pendiente} onClick={ver}>
            <Paperclip size={14} /> Ver archivo ({examen.archivo_nombre})
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
        <span className="text-[12px] font-semibold text-slate-500">Resultado</span>
        {archivos.map((f) => (
          <button key={f.id} type="button" onClick={() => setViendo(f)} title={f.nombre}
            className="inline-flex max-w-[16rem] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-slate-700 hover:border-marca-300 hover:bg-marca-50">
            {f.mime === "application/pdf" ? <FileText size={14} /> : <FileImage size={14} />}<span className="truncate">{f.nombre}</span>
          </button>
        ))}
        {archivos.length === 0 && !examen.archivo_path && <span className="text-[12px] text-slate-400">Aún sin archivo.</span>}
        <button type="button" className={`${botonPrimario} ml-auto`} onClick={() => setSubiendo(true)}><Upload size={15} /> Subir resultado</button>
      </div>
      {subiendo && <ModalSubir pacienteId={pacienteId} examenId={examen.id} descripcionInicial={examen.descripcion} onCerrar={() => setSubiendo(false)} />}
      {viendo && <VisorArchivo id={viendo.id} nombre={viendo.nombre} mime={viendo.mime} puedeAnotar onCerrar={() => setViendo(null)} />}
      <Aviso aviso={aviso} />
    </article>
  );
}

export function ModalExamen({ pacienteId, atenciones, atencionInicial, onCerrar }: { pacienteId: string; atenciones: Fila[]; atencionInicial?: string; onCerrar: () => void }) {
  const { pendiente, aviso, ejecutar } = useAccion();
  const [atencion, setAtencion] = useState(atencionInicial ?? atenciones[0]?.id ?? "");
  const [tipo, setTipo] = useState<keyof typeof TIPOS>("radiografia");
  const [descripcion, setDescripcion] = useState("");
  const [piezas, setPiezas] = useState<number[]>([]);

  return (
    <Modal titulo="Indicar examen auxiliar" ancho="max-w-xl" onCerrar={onCerrar}>
      <div className="space-y-4">
        <div>
          <span className={etiqueta}>Atención</span>
          <Select className="mt-1.5" value={atencion} onChange={setAtencion}
            opciones={atenciones.map((a) => ({ value: a.id, label: `${formatearFecha(a.fecha)} · ${a.motivo_consulta}` }))} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className={etiqueta}>Tipo</span>
            <Select className="mt-1.5" value={tipo} onChange={(v) => setTipo(v as keyof typeof TIPOS)}
              opciones={Object.entries(TIPOS).map(([v, t]) => ({ value: v, label: t }))} />
          </div>
          <label className={etiqueta}>Descripción
            <input className={input} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} maxLength={300} placeholder="Ej. Periapical" />
          </label>
        </div>
        <div><span className={etiqueta}>Piezas dentarias (una o más)</span><SelectorPiezas valor={piezas} onChange={setPiezas} /></div>
        <Aviso aviso={aviso} />
        <PieModal onCerrar={onCerrar}>
          <button disabled={pendiente || !atencion} className={botonPrimario}
            onClick={() => ejecutar(() => crearExamen(pacienteId, { atencion_id: atencion, tipo, descripcion, piezas }), undefined, onCerrar)}>
            {pendiente ? "Guardando…" : "Indicar examen"}
          </button>
        </PieModal>
      </div>
    </Modal>
  );
}

export function PestanaExamenes({ pacienteId, atenciones, examenes }: { pacienteId: string; atenciones: Fila[]; examenes: Fila[] }) {
  const [nuevo, setNuevo] = useState(false);
  const [fecha, setFecha] = useState("");
  const visibles = fecha ? examenes.filter((e) => diaDe(e.fecha_indicacion) === fecha) : examenes;

  return (
    <div className="space-y-4">
      <Encabezado titulo="Exámenes auxiliares" descripcion="Radiografías, tomografías y otros estudios; adjunte el resultado cuando esté listo."
        accion={<button disabled={atenciones.length === 0} className={botonPrimario} onClick={() => setNuevo(true)}><Plus size={16} /> Indicar examen</button>} />
      {atenciones.length === 0 && (
        <p className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-[12.5px] text-slate-600">Registre primero una atención (pestaña Atenciones): el examen se vincula a ella.</p>
      )}
      <FiltroFechas fechas={examenes.map((e) => e.fecha_indicacion)} valor={fecha} onChange={setFecha} />
      {examenes.length === 0 && atenciones.length > 0 && <Vacio>Aún no hay exámenes indicados.</Vacio>}
      <div className="space-y-4 max-h-[calc(100dvh-19rem)] min-h-64 overflow-y-auto overscroll-contain pr-1">
        {visibles.map((e) => <TarjetaExamen key={e.id} pacienteId={pacienteId} examen={e} />)}
      </div>
      {nuevo && <ModalExamen pacienteId={pacienteId} atenciones={atenciones} onCerrar={() => setNuevo(false)} />}
    </div>
  );
}
