"use client";

import { MessageCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { fechaLarga, hora12 } from "@/lib/fechas";
import { marcarRecordatorioEnviado } from "./actions";
import { Modal } from "@/components/Modal";
import type { Cita } from "./tipos";
import { enlaceWhatsApp, mensajeWhatsApp } from "./whatsapp";

/** Citas de mañana sin recordatorio: se envían una por una (el navegador sólo permite abrir WhatsApp tras cada clic). */
export function Recordatorios({
  fecha, citas, consultorio, onEnviado, onCerrar,
}: {
  consultorio: string;
  fecha: string;
  citas: Cita[];
  onEnviado: (id: string) => void;
  onCerrar: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function enviar(c: Cita) {
    const url = enlaceWhatsApp(c.paciente_celular, mensajeWhatsApp("recordatorio", c, undefined, consultorio));
    if (!url) return setError(`${c.paciente_nombre}: no tiene un celular válido registrado.`);
    setError(null);
    window.open(url, "_blank", "noopener,noreferrer");
    iniciar(async () => {
      const r = await marcarRecordatorioEnviado(c.id);
      if (r.ok) onEnviado(c.id);
    });
  }

  return (
    <Modal titulo="Recordatorios de mañana" onCerrar={onCerrar}>
      <p className="mb-3 text-[13px] text-slate-600">
        Citas del {fechaLarga(fecha)} sin recordatorio enviado. Toque “Enviar” en cada una: se abre WhatsApp con el mensaje listo.
      </p>
      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
      {citas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-[13px] text-slate-500">
          No hay recordatorios pendientes para mañana.
        </p>
      ) : (
        <ul className="space-y-2">
          {citas.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-slate-900">{c.paciente_nombre}</p>
                <p className="text-[12px] text-slate-500">{hora12(c.hora_inicio)} · {c.motivo}</p>
                {!c.paciente_celular && <p className="text-[11px] text-amber-700">Sin celular</p>}
              </div>
              <button disabled={pendiente || !c.paciente_celular} onClick={() => enviar(c)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-marca-600 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-marca-700 disabled:opacity-40">
                <MessageCircle size={14} /> Enviar
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
