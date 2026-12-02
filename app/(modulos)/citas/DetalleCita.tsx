"use client";

import { Ban, CalendarClock, Check, Clock, MessageCircle, Phone, Stethoscope, UserRound, UserX } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { fechaLarga, hora12 } from "@/lib/fechas";
import { cambiarEstadoCita, contarInasistencias, marcarRecordatorioEnviado, reprogramarCita } from "./actions";
import { Modal } from "@/components/Modal";
import { botonBorde, botonPrimario, etiqueta } from "@/components/Panel";
import { COLOR_ESTADO, ETIQUETA_ESTADO, type Cita, type EstadoCita } from "./tipos";
import { enlaceWhatsApp, mensajeWhatsApp, type TipoMensaje } from "./whatsapp";
import { DatePicker } from "@/components/ui/DatePicker";
import { TimePicker } from "@/components/ui/TimePicker";
import { horasDeInicio, type Horario } from "@/lib/horario";

export function DetalleCita({
  cita, esOdontologo, horario, consultorio, onCerrar, onCambio,
}: {
  horario: Horario;
  consultorio: string;
  cita: Cita;
  esOdontologo: boolean;
  onCerrar: () => void;
  /** `reemplazar` actualiza/agrega citas en el calendario. */
  onCambio: (reemplazar: Cita[], seleccion: Cita | null) => void;
}) {
  const HORAS = useMemo(() => horasDeInicio(horario), [horario]);
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [reprog, setReprog] = useState<{ fecha: string; hora: string } | null>(null);
  const [ultimaReprog, setUltimaReprog] = useState<{ anterior: Cita; nueva: { fecha: string; hora_inicio: string } } | null>(null);
  const col = COLOR_ESTADO[cita.estado];
  const abierta = cita.estado === "programada" || cita.estado === "confirmada" || cita.estado === "llego";
  const [inasistencias, setInasistencias] = useState<number | null>(null);
  useEffect(() => {
    let vigente = true;
    contarInasistencias(cita.paciente_id).then((n) => vigente && setInasistencias(n)).catch(() => {});
    return () => { vigente = false; };
  }, [cita.paciente_id]);

  function estado(nuevo: EstadoCita) {
    setError(null);
    iniciar(async () => {
      const r = await cambiarEstadoCita(cita.id, nuevo);
      if (r.ok) onCambio([r.datos], r.datos); else setError(r.error);
    });
  }

  function reprogramar() {
    if (!reprog) return;
    setError(null);
    iniciar(async () => {
      const r = await reprogramarCita(cita.id, { fecha: reprog.fecha, hora_inicio: reprog.hora });
      if (r.ok) {
        setUltimaReprog({ anterior: r.datos.anterior, nueva: { fecha: r.datos.nueva.fecha, hora_inicio: r.datos.nueva.hora_inicio } });
        setReprog(null);
        onCambio([r.datos.anterior, r.datos.nueva], r.datos.nueva);
      } else setError(r.error);
    });
  }

  function whatsapp(tipo: TipoMensaje, base: Cita, nueva?: { fecha: string; hora_inicio: string }) {
    const url = enlaceWhatsApp(base.paciente_celular, mensajeWhatsApp(tipo, base, nueva, consultorio));
    if (!url) return setError("El paciente no tiene un celular válido registrado.");
    setError(null);
    window.open(url, "_blank", "noopener,noreferrer");
    if (tipo === "recordatorio") {
      iniciar(async () => {
        await marcarRecordatorioEnviado(base.id);
        onCambio([{ ...base, recordatorio_enviado_en: new Date().toISOString() }], null);
      });
    }
  }

  return (
    <Modal titulo="Detalle de la cita" onCerrar={onCerrar}>
      <div className="space-y-5">
        <div className="rounded-xl border p-3" style={{ background: col.fondo, borderColor: col.solido + "55" }}>
          <span className="inline-block rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: col.solido, color: "#fff" }}>
            {ETIQUETA_ESTADO[cita.estado]}
          </span>
          <p className="mt-2 text-[15px] font-bold" style={{ color: col.texto }}>{cita.paciente_nombre}</p>
          <p className="text-[13px]" style={{ color: col.texto }}>{cita.motivo}</p>
          <p className="mt-1 text-[12px] opacity-80" style={{ color: col.texto }}>
            {cita.tipo_nombre}{cita.tipo_cobra ? "" : " · sin cobro"}
          </p>
        </div>

        <dl className="space-y-2.5 text-[13px]">
          <div className="flex items-center gap-2.5"><Clock size={16} className="text-slate-400" />
            <dd>{fechaLarga(cita.fecha)} · {hora12(cita.hora_inicio)} ({cita.duracion_min} min)</dd></div>
          <div className="flex items-center gap-2.5"><Stethoscope size={16} className="text-slate-400" /><dd>{cita.odontologo_nombre}</dd></div>
          <div className="flex items-center gap-2.5"><Phone size={16} className="text-slate-400" /><dd>{cita.paciente_celular ?? "Sin celular registrado"}</dd></div>
          {cita.observaciones && <div className="text-slate-600">{cita.observaciones}</div>}
          {inasistencias !== null && inasistencias > 0 && (
            <div className="text-[12px] font-semibold text-amber-700">⚠ {inasistencias} {inasistencias === 1 ? "inasistencia registrada" : "inasistencias registradas"} de este paciente</div>
          )}
          {cita.recordatorio_enviado_en && (
            <div className="text-[12px] text-emerald-700">✓ Recordatorio enviado el {new Date(cita.recordatorio_enviado_en).toLocaleDateString("es-PE")}</div>
          )}
        </dl>

        <Link href={`/pacientes/${cita.paciente_id}${esOdontologo ? "?tab=atenciones" : ""}`}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-marca-700 hover:underline">
          <UserRound size={15} /> Ver ficha del paciente
        </Link>

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}

        {abierta && (
          <section className="space-y-2">
            <h3 className="text-[12px] font-bold uppercase tracking-wide text-slate-400">Estado</h3>
            <div className="flex flex-wrap gap-2">
              {cita.estado === "programada" && (
                <button className={botonBorde} disabled={pendiente} onClick={() => estado("confirmada")}><Check size={15} /> Confirmar</button>
              )}
              {cita.estado !== "llego" && (
                <button className={botonBorde} disabled={pendiente} onClick={() => estado("llego")}><UserRound size={15} /> Llegó</button>
              )}
              <button className={botonBorde} disabled={pendiente} onClick={() => estado("atendida")}><Stethoscope size={15} /> Atendida</button>
              <button className={botonBorde} disabled={pendiente} onClick={() => estado("no_asistio")}><UserX size={15} /> No asistió</button>
              <button className={`${botonBorde} text-red-700`} disabled={pendiente} onClick={() => estado("cancelada")}><Ban size={15} /> Cancelar</button>
              <button className={botonBorde} disabled={pendiente} onClick={() => setReprog({ fecha: cita.fecha, hora: cita.hora_inicio })}>
                <CalendarClock size={15} /> Reprogramar
              </button>
            </div>
          </section>
        )}

        {reprog && (
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <h3 className="text-[12px] font-bold uppercase tracking-wide text-slate-400">Nueva fecha y hora</h3>
            <div className="grid grid-cols-2 gap-3">
              <div><span className={etiqueta}>Fecha</span><DatePicker className="mt-1.5" value={reprog.fecha} onChange={(v) => setReprog({ ...reprog, fecha: v })} /></div>
              <div><span className={etiqueta}>Hora</span><TimePicker className="mt-1.5" value={reprog.hora} onChange={(v) => setReprog({ ...reprog, hora: v })} opciones={HORAS} /></div>
            </div>
            <div className="flex gap-2">
              <button className={botonPrimario} disabled={pendiente} onClick={reprogramar}>Confirmar reprogramación</button>
              <button className={botonBorde} onClick={() => setReprog(null)}>Volver</button>
            </div>
          </section>
        )}

        <section className="space-y-2">
          <h3 className="text-[12px] font-bold uppercase tracking-wide text-slate-400">WhatsApp</h3>
          <div className="flex flex-col gap-2">
            {abierta && (
              <button className={botonPrimario} disabled={pendiente} onClick={() => whatsapp("recordatorio", cita)}>
                <MessageCircle size={16} /> Enviar recordatorio por WhatsApp
              </button>
            )}
            {cita.estado === "cancelada" && (
              <button className={botonPrimario} disabled={pendiente} onClick={() => whatsapp("cancelacion", cita)}>
                <MessageCircle size={16} /> Avisar cancelación por WhatsApp
              </button>
            )}
            {ultimaReprog && (
              <button className={botonPrimario} disabled={pendiente} onClick={() => whatsapp("reprogramacion", ultimaReprog.anterior, ultimaReprog.nueva)}>
                <MessageCircle size={16} /> Avisar reprogramación por WhatsApp
              </button>
            )}
            {!abierta && cita.estado !== "cancelada" && !ultimaReprog && (
              <p className="text-[12.5px] text-slate-500">No hay mensajes pendientes para esta cita.</p>
            )}
          </div>
        </section>
      </div>
    </Modal>
  );
}
