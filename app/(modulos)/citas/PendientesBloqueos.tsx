"use client";

import { MessageCircle, Trash2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Modal } from "@/components/Modal";
import { botonBorde, botonPrimario, campo, etiqueta } from "@/components/Panel";
import { DatePicker } from "@/components/ui/DatePicker";
import { Select } from "@/components/ui/Select";
import { TimePicker } from "@/components/ui/TimePicker";
import { formatearFecha } from "@/lib/formato";
import { hoyIso, hora12 } from "@/lib/fechas";
import { horasDeInicio, type Horario } from "@/lib/horario";
import { crearBloqueo, eliminarBloqueo, pendientesPorReprogramar, type Bloqueo } from "./actions";
import { COLOR_ESTADO, ETIQUETA_ESTADO, type Cita, type Odontologo } from "./tipos";
import { enlaceWhatsApp, mensajeWhatsApp } from "./whatsapp";

function ItemCita({ c, consultorio, onAbrir }: { c: Cita; consultorio: string; onAbrir: (c: Cita) => void }) {
  const col = COLOR_ESTADO[c.estado];
  const url = enlaceWhatsApp(c.paciente_celular, mensajeWhatsApp(c.estado === "cancelada" ? "cancelacion" : "reprogramacion", c, undefined, consultorio));
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
      <button type="button" onClick={() => onAbrir(c)} className="min-w-0 text-left">
        <span className="block truncate text-[13px] font-bold text-slate-900">{c.paciente_nombre}</span>
        <span className="block text-[12px] text-slate-500">{formatearFecha(c.fecha)} · {hora12(c.hora_inicio)} · {c.motivo}</span>
        <span className="mt-1 inline-block rounded-full px-2 py-0.5 text-[10.5px] font-bold" style={{ background: col.fondo, color: col.texto }}>{ETIQUETA_ESTADO[c.estado]}</span>
      </button>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className={`${botonBorde} shrink-0`} title="Avisar por WhatsApp"><MessageCircle size={15} /> WhatsApp</a>
      ) : <span className="shrink-0 text-[11px] text-slate-400">Sin celular</span>}
    </li>
  );
}

/** Citas canceladas o con inasistencia que aún no se reprogramaron. */
export function PendientesReprogramar({ consultorio, onAbrir, onCerrar }: { consultorio: string; onAbrir: (c: Cita) => void; onCerrar: () => void }) {
  const [lista, setLista] = useState<Cita[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    pendientesPorReprogramar().then((r) => (r.ok ? setLista(r.datos) : setError(r.error))).catch(() => setError("No se pudieron cargar los pendientes."));
  }, []);
  return (
    <Modal titulo="Pendientes por reprogramar" ancho="max-w-xl" onCerrar={onCerrar}>
      <p className="mb-3 text-[12.5px] text-slate-500">Canceladas o con inasistencia (últimos 60 días) que aún no tienen una nueva cita. Abra una para reprogramarla.</p>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
      {!lista && !error && <p className="py-6 text-center text-[13px] text-slate-400">Cargando…</p>}
      {lista && lista.length === 0 && <p className="py-6 text-center text-[13px] text-slate-500">No hay citas pendientes por reprogramar.</p>}
      {lista && lista.length > 0 && (
        <ul className="max-h-[60dvh] space-y-2 overflow-y-auto">{lista.map((c) => <ItemCita key={c.id} c={c} consultorio={consultorio} onAbrir={onAbrir} />)}</ul>
      )}
    </Modal>
  );
}

/** Bloquear horas u un día completo del odontólogo; muestra las citas que quedan afectadas y los bloqueos del rango visible. */
export function BloquearHorario({
  odontologos, horario, consultorio, bloqueos, odontologoInicial, onCreado, onEliminado, onAbrir, onCerrar,
}: {
  odontologos: Odontologo[]; horario: Horario; consultorio: string; bloqueos: Bloqueo[]; odontologoInicial: string;
  onCreado: (b: Bloqueo) => void; onEliminado: (id: string) => void; onAbrir: (c: Cita) => void; onCerrar: () => void;
}) {
  const HORAS = horasDeInicio(horario);
  const FINES = [...HORAS.slice(1), "20:00"];
  const [odontologo, setOdontologo] = useState(odontologoInicial || odontologos[0]?.id || "");
  const [fecha, setFecha] = useState(hoyIso());
  const [desde, setDesde] = useState(HORAS[0] ?? "08:00");
  const [hasta, setHasta] = useState(FINES[FINES.length - 1] ?? "20:00");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [afectadas, setAfectadas] = useState<Cita[] | null>(null);
  const [pendiente, iniciar] = useTransition();

  function crear() {
    setError(null);
    iniciar(async () => {
      const r = await crearBloqueo({ odontologo_id: odontologo, fecha, hora_inicio: desde, hora_fin: hasta, motivo });
      if (!r.ok) { setError(r.error); return; }
      onCreado(r.datos.bloqueo);
      setAfectadas(r.datos.afectadas);
      setMotivo("");
    });
  }
  function quitar(id: string) {
    iniciar(async () => { const r = await eliminarBloqueo(id); if (r.ok) onEliminado(id); else setError(r.error); });
  }
  const nombreOd = (id: string) => odontologos.find((o) => o.id === id)?.nombre ?? "—";

  return (
    <Modal titulo="Bloquear horario" ancho="max-w-xl" onCerrar={onCerrar}>
      <div className="space-y-4">
        <p className="text-[12.5px] text-slate-500">Marque cuándo el odontólogo no está disponible (vacaciones, permiso, congreso). No se podrá agendar en ese tramo.</p>
        {odontologos.length > 1 && (
          <div><span className={etiqueta}>Odontólogo</span><Select className="mt-1.5" value={odontologo} onChange={setOdontologo} opciones={odontologos.map((o) => ({ value: o.id, label: o.nombre }))} /></div>
        )}
        <div className="grid grid-cols-3 gap-3">
          <div><span className={etiqueta}>Fecha</span><DatePicker className="mt-1.5" value={fecha} onChange={setFecha} /></div>
          <div><span className={etiqueta}>Desde</span><TimePicker className="mt-1.5" value={desde} onChange={setDesde} opciones={HORAS} /></div>
          <div><span className={etiqueta}>Hasta</span><TimePicker className="mt-1.5" value={hasta} onChange={setHasta} opciones={FINES} /></div>
        </div>
        <label className={etiqueta}>Motivo (opcional)<input className={campo} maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Vacaciones, congreso…" /></label>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
        <div className="flex justify-end"><button type="button" className={botonPrimario} disabled={pendiente || !odontologo} onClick={crear}>{pendiente ? "Guardando…" : "Bloquear horario"}</button></div>

        {afectadas && (
          <section className="space-y-2 border-t border-slate-100 pt-4">
            <h3 className="text-[13px] font-bold text-slate-900">Citas afectadas ({afectadas.length})</h3>
            {afectadas.length === 0
              ? <p className="text-[12.5px] text-slate-500">No hay citas dentro de ese tramo.</p>
              : <><p className="text-[12px] text-slate-500">Reprograme cada una (se abre su detalle) y avise al paciente.</p>
                  <ul className="space-y-2">{afectadas.map((c) => <ItemCita key={c.id} c={c} consultorio={consultorio} onAbrir={onAbrir} />)}</ul></>}
          </section>
        )}

        {bloqueos.length > 0 && (
          <section className="space-y-2 border-t border-slate-100 pt-4">
            <h3 className="text-[13px] font-bold text-slate-900">Bloqueos en el rango visible</h3>
            <ul className="space-y-1.5">
              {bloqueos.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 text-[12.5px]">
                  <span className="min-w-0 text-slate-700"><b>{formatearFecha(b.fecha)}</b> · {hora12(b.hora_inicio)}–{hora12(b.hora_fin)} · {nombreOd(b.odontologo_id)}{b.motivo ? ` · ${b.motivo}` : ""}</span>
                  <button type="button" aria-label="Quitar bloqueo" disabled={pendiente} onClick={() => quitar(b.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
}
