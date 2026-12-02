"use client";

import { Eye, FileImage, FileText, Plus, Trash2, Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Modal } from "@/components/Modal";
import { Select } from "@/components/ui/Select";
import { botonBorde, botonPrimario, campo, etiqueta } from "@/components/Panel";
import { formatearFecha } from "@/lib/formato";
import { eliminarArchivo, subirArchivo } from "./actions";
import { VisorArchivo } from "./VisorArchivo";

export interface ArchivoFila { miniatura?: string | null; id: string; nombre: string; descripcion: string | null; mime: string; tamano: number; created_at: string; autor: string; atencion?: string | null }

const tamanoTexto = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export interface AtencionOpcion { id: string; etiqueta: string }

export function ModalSubir({ pacienteId, atenciones = [], atencionInicial = "", examenId = "", descripcionInicial = "", onCerrar }: { pacienteId: string; atenciones?: AtencionOpcion[]; atencionInicial?: string; examenId?: string; descripcionInicial?: string; onCerrar: () => void }) {
  const [atencion, setAtencion] = useState(atencionInicial);
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [descripcion, setDescripcion] = useState(descripcionInicial);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function subir() {
    if (!archivo) return;
    setError(null);
    const fd = new FormData();
    fd.set("archivo", archivo);
    fd.set("descripcion", descripcion);
    fd.set("atencion_id", atencion);
    if (examenId) fd.set("examen_id", examenId);
    iniciar(async () => {
      const r = await subirArchivo(pacienteId, fd);
      if (!r.ok) { setError(r.error); return; }
      onCerrar();
    });
  }

  return (
    <Modal titulo={examenId ? "Subir resultado del examen" : "Subir archivo"} ancho="max-w-md" onCerrar={onCerrar}>
      <div className="space-y-4">
        <div>
          <input ref={entrada} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
          <button type="button" onClick={() => entrada.current?.click()}
            className="flex w-full flex-col items-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-[13px] text-slate-500 transition-colors hover:border-marca-400 hover:bg-marca-50/40">
            <Upload size={22} className="text-slate-400" />
            {archivo ? <span className="font-semibold text-slate-800">{archivo.name} · {tamanoTexto(archivo.size)}</span> : "Elegir PDF o imagen (máx. 15 MB)"}
          </button>
        </div>
        <label className={etiqueta}>Descripción (opcional)
          <input className={campo} value={descripcion} maxLength={300} onChange={(e) => setDescripcion(e.target.value)} placeholder="Ej. Radiografía panorámica, consentimiento firmado…" />
        </label>
        {atenciones.length > 0 && !examenId && (
          <div>
            <span className={etiqueta}>Atención vinculada (opcional)</span>
            <Select className="mt-1.5" value={atencion} onChange={setAtencion}
              opciones={[{ value: "", label: "— sin vincular —" }, ...atenciones.map((a) => ({ value: a.id, label: a.etiqueta }))]} />
          </div>
        )}
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button type="button" className={botonBorde} onClick={onCerrar}>Cancelar</button>
          <button type="button" className={botonPrimario} disabled={pendiente || !archivo} onClick={subir}>{pendiente ? "Subiendo…" : "Subir archivo"}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Archivos del paciente (documentos, radiografías, consentimientos). Suben todos los roles; eliminan administrador y odontólogo. */
export function PestanaArchivos({ pacienteId, archivos, atenciones = [], puedeEliminar, puedeAnotar = false }: { pacienteId: string; archivos: ArchivoFila[]; atenciones?: AtencionOpcion[]; puedeEliminar: boolean; puedeAnotar?: boolean }) {
  const [subiendo, setSubiendo] = useState(false);
  const [aEliminar, setAEliminar] = useState<ArchivoFila | null>(null);
  const [viendo, setViendo] = useState<ArchivoFila | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function eliminar() {
    if (!aEliminar) return;
    setError(null);
    iniciar(async () => {
      const r = await eliminarArchivo(pacienteId, aEliminar.id);
      if (!r.ok) { setError(r.error); return; }
      setAEliminar(null);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">Archivos</h2>
          <p className="text-[12px] text-slate-500">{archivos.length === 0 ? "Documentos, radiografías y consentimientos del paciente." : `${archivos.length} ${archivos.length === 1 ? "archivo" : "archivos"}.`}</p>
        </div>
        <button className={botonPrimario} onClick={() => setSubiendo(true)}><Plus size={16} /> Subir archivo</button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}

      {archivos.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-[13px] text-slate-500">Aún no hay archivos de este paciente.</p>
      ) : (
        <ul className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-3 max-h-[calc(100dvh-19rem)] min-h-64 overflow-y-auto overscroll-contain pr-1">
          {archivos.map((a) => (
            <li key={a.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <button type="button" onClick={() => setViendo(a)} aria-label={`Ver ${a.nombre}`} className="block h-40 w-full bg-slate-50">
                {a.miniatura
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={a.miniatura} alt="" className="h-full w-full object-cover" />
                  : <span className="flex h-full flex-col items-center justify-center gap-1 text-slate-400"><FileText size={30} /><span className="text-[11px] font-semibold">PDF</span></span>}
              </button>
              <div className="flex items-start gap-3 px-4 pt-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-500">
                  {a.mime === "application/pdf" ? <FileText size={20} /> : <FileImage size={20} />}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-slate-900" title={a.nombre}>{a.nombre}</p>
                  <p className="text-[12px] text-slate-500">{formatearFecha(a.created_at)} · {tamanoTexto(a.tamano)}</p>
                  {a.atencion && <p className="truncate text-[11.5px] font-semibold text-marca-700" title={a.atencion}>Atención: {a.atencion}</p>}
                </div>
              </div>
              {a.descripcion && <p className="px-4 pt-2 text-[12.5px] text-slate-600">{a.descripcion}</p>}
              <div className="mx-4 mt-3 border-t border-slate-100" />
              <div className="flex items-center justify-between gap-2 px-4 py-3">
                <span className="truncate text-[11.5px] text-slate-400">Subió {a.autor}</span>
                <div className="flex gap-1.5">
                  <button type="button" aria-label={`Ver ${a.nombre}`} title="Ver" onClick={() => setViendo(a)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-marca-700"><Eye size={17} /></button>
                  {puedeEliminar && (
                    <button type="button" aria-label={`Eliminar ${a.nombre}`} onClick={() => setAEliminar(a)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {viendo && <VisorArchivo id={viendo.id} nombre={viendo.nombre} mime={viendo.mime} puedeAnotar={puedeAnotar} onCerrar={() => setViendo(null)} />}
      {subiendo && <ModalSubir pacienteId={pacienteId} atenciones={atenciones} onCerrar={() => setSubiendo(false)} />}
      {aEliminar && (
        <Modal titulo="Eliminar archivo" ancho="max-w-md" onCerrar={() => setAEliminar(null)}>
          <div className="space-y-4">
            <p className="text-[13px] text-slate-600">¿Eliminar <strong className="text-slate-900">{aEliminar.nombre}</strong>? No se puede deshacer.</p>
            <div className="flex justify-end gap-2">
              <button className={botonBorde} onClick={() => setAEliminar(null)}>Cancelar</button>
              <button disabled={pendiente} onClick={eliminar} className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"><Trash2 size={15} /> Eliminar</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
