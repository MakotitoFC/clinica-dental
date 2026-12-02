"use client";

import { Clock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { hora12 } from "@/lib/fechas";
import { PanelFlotante } from "./PanelFlotante";

/**
 * Selector de hora con diseño propio. Recibe la lista de horas permitidas (formato "HH:MM"), así que solo ofrece
 * horarios válidos (p. ej. el horario de atención). Se muestra en formato de 12 horas; el valor es de 24 horas.
 */
export function TimePicker({
  value, onChange, opciones, placeholder = "Seleccionar hora…", className = "", disabled = false, ariaLabel, name,
}: {
  value: string;
  onChange: (v: string) => void;
  opciones: string[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
  name?: string;
}) {
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    requestAnimationFrame(() => lista.current?.querySelector<HTMLElement>('[data-sel="true"]')?.scrollIntoView({ block: "center" }));
  }, [abierto]);

  return (
    <div className={className}>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={boton}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        onClick={() => setAbierto((a) => !a)}
        className="flex h-10 w-full items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-left text-[13px] outline-none transition-colors hover:border-slate-400 focus:border-marca-500 focus:ring-2 focus:ring-marca-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
      >
        <Clock size={15} className="shrink-0 text-slate-400" />
        <span className={value ? "text-slate-800" : "text-slate-400"}>{value ? hora12(value) : placeholder}</span>
      </button>

      <PanelFlotante ancla={boton} abierto={abierto} onCerrar={() => setAbierto(false)} anchoIgual className="flex flex-col">
        <div ref={lista} className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
          {opciones.map((h, i) => {
            const sel = h === value;
            const nuevaParte = i === 0 || (Number(h.slice(0, 2)) >= 12) !== (Number(opciones[i - 1].slice(0, 2)) >= 12);
            return (
              <div key={h}>
                {nuevaParte && <p className="px-3 pb-1 pt-2 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">{Number(h.slice(0, 2)) < 12 ? "Mañana" : "Tarde"}</p>}
                <button type="button" data-sel={sel} onClick={() => { onChange(h); setAbierto(false); }}
                  className={`flex w-full items-center px-3 py-1.5 text-left text-[13px] transition-colors ${sel ? "bg-marca-50 font-semibold text-marca-700" : "text-slate-700 hover:bg-slate-50"}`}>
                  {hora12(h)}
                </button>
              </div>
            );
          })}
        </div>
      </PanelFlotante>
    </div>
  );
}
