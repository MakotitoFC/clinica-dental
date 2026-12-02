"use client";

import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { aIso, desdeIso, hoyIso } from "@/lib/fechas";
import { PanelFlotante } from "./PanelFlotante";

const DIAS = ["L", "M", "X", "J", "V", "S", "D"];
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MESES_CORTO = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

const mostrar = (iso: string) => {
  const d = desdeIso(iso);
  return `${d.getDate()} ${MESES_CORTO[d.getMonth()].toLowerCase()} ${d.getFullYear()}`;
};

/**
 * Selector de fecha con diseño propio (el <input type="date"> nativo no se puede estilizar).
 * Vistas de días, meses y años; `min`/`max` en formato AAAA-MM-DD; campo oculto opcional (`name`) para formularios.
 */
export function DatePicker({
  value, onChange, placeholder = "Seleccionar fecha…", className = "", min, max, disabled = false,
  limpiable = false, name, ariaLabel, compacto = false,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  /** Muestra una «x» para dejar el campo vacío (filtros). */
  limpiable?: boolean;
  name?: string;
  ariaLabel?: string;
  compacto?: boolean;
}) {
  const boton = useRef<HTMLButtonElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<"dias" | "meses" | "anios">("dias");
  const sel = value ? desdeIso(value) : null;
  const [ref, setRef] = useState(() => sel ?? new Date());
  const [bloque, setBloque] = useState(() => (sel ?? new Date()).getFullYear() - 5);

  useEffect(() => {
    if (!abierto) return;
    const base = value ? desdeIso(value) : new Date();
    setRef(base); setVista("dias"); setBloque(base.getFullYear() - 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const anio = ref.getFullYear(), mes = ref.getMonth();
  const inicioOffset = (new Date(anio, mes, 1).getDay() + 6) % 7; // lunes = 0
  const diasMes = new Date(anio, mes + 1, 0).getDate();
  const celdas: (Date | null)[] = [...Array(inicioOffset).fill(null), ...Array.from({ length: diasMes }, (_, i) => new Date(anio, mes, i + 1))];
  const hoy = hoyIso();
  const fuera = (iso: string) => (!!min && iso < min) || (!!max && iso > max);

  const anterior = () => (vista === "dias" ? setRef(new Date(anio, mes - 1, 1)) : vista === "meses" ? setRef(new Date(anio - 1, mes, 1)) : setBloque((b) => b - 12));
  const siguiente = () => (vista === "dias" ? setRef(new Date(anio, mes + 1, 1)) : vista === "meses" ? setRef(new Date(anio + 1, mes, 1)) : setBloque((b) => b + 12));
  const btnTitulo = "rounded-lg px-2 py-1 text-[13px] font-semibold text-slate-700 hover:bg-slate-100 hover:text-marca-700";

  return (
    <div className={className}>
      {name && <input type="hidden" name={name} value={value} />}
      <div className="relative">
        <button
          ref={boton}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          onClick={() => setAbierto((a) => !a)}
          className={`flex w-full items-center gap-2 rounded-xl border border-slate-300 bg-white text-left outline-none transition-colors hover:border-slate-400 focus:border-marca-500 focus:ring-2 focus:ring-marca-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 ${
            compacto ? "h-8 px-2.5 text-[12px]" : "h-10 px-3 text-[13px]"} ${limpiable && value ? "pr-8" : ""}`}
        >
          <CalendarDays size={15} className="shrink-0 text-slate-400" />
          <span className={`truncate ${value ? "text-slate-800" : "text-slate-400"}`}>{value ? mostrar(value) : placeholder}</span>
        </button>
        {limpiable && value && !disabled && (
          <button type="button" aria-label="Quitar fecha" onClick={() => onChange("")}
            className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X size={14} />
          </button>
        )}
      </div>

      <PanelFlotante ancla={boton} abierto={abierto} onCerrar={() => setAbierto(false)} className="w-[272px] p-3">
        <div className="mb-2 flex items-center justify-between">
          <button type="button" onClick={anterior} aria-label="Anterior" className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><ChevronLeft size={16} /></button>
          {vista === "dias" && (
            <div className="flex items-center gap-0.5">
              <button type="button" className={btnTitulo} onClick={() => setVista("meses")}>{MESES[mes]}</button>
              <button type="button" className={btnTitulo} onClick={() => setVista("anios")}>{anio}</button>
            </div>
          )}
          {vista === "meses" && <button type="button" className={btnTitulo} onClick={() => setVista("anios")}>{anio}</button>}
          {vista === "anios" && <span className="text-[13px] font-semibold text-slate-700">{bloque} – {bloque + 11}</span>}
          <button type="button" onClick={siguiente} aria-label="Siguiente" className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><ChevronRight size={16} /></button>
        </div>

        {vista === "dias" && (
          <>
            <div className="mb-1 grid grid-cols-7 gap-0.5">
              {DIAS.map((d) => <span key={d} className="py-1 text-center text-[10px] font-bold text-slate-400">{d}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-0.5">
              {celdas.map((d, i) => {
                if (!d) return <div key={i} />;
                const iso = aIso(d);
                const esSel = iso === value, esHoy = iso === hoy, deshabilitado = fuera(iso);
                return (
                  <button key={iso} type="button" disabled={deshabilitado} onClick={() => { onChange(iso); setAbierto(false); }}
                    className={`flex h-8 w-full items-center justify-center rounded-lg text-[12px] transition-colors ${
                      esSel ? "bg-marca-600 font-semibold text-white"
                        : deshabilitado ? "cursor-not-allowed text-slate-300"
                          : esHoy ? "bg-marca-50 font-semibold text-marca-700 hover:bg-marca-100"
                            : "text-slate-700 hover:bg-slate-100"}`}>
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between border-t border-slate-100 pt-2">
              <button type="button" disabled={fuera(hoy)} onClick={() => { onChange(hoy); setAbierto(false); }}
                className="rounded-lg px-2 py-1 text-[12px] font-semibold text-marca-700 hover:bg-marca-50 disabled:cursor-not-allowed disabled:opacity-40">Hoy</button>
              {limpiable && value && (
                <button type="button" onClick={() => { onChange(""); setAbierto(false); }}
                  className="rounded-lg px-2 py-1 text-[12px] font-semibold text-slate-500 hover:bg-slate-100">Limpiar</button>
              )}
            </div>
          </>
        )}

        {vista === "meses" && (
          <div className="grid grid-cols-3 gap-1.5">
            {MESES_CORTO.map((m, i) => (
              <button key={m} type="button" onClick={() => { setRef(new Date(anio, i, 1)); setVista("dias"); }}
                className={`rounded-lg py-2 text-[12.5px] font-medium ${i === mes ? "bg-marca-600 text-white" : "text-slate-700 hover:bg-slate-100"}`}>{m}</button>
            ))}
          </div>
        )}

        {vista === "anios" && (
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 12 }, (_, i) => bloque + i).map((a) => (
              <button key={a} type="button" onClick={() => { setRef(new Date(a, mes, 1)); setVista("meses"); }}
                className={`rounded-lg py-2 text-[12.5px] font-medium ${a === anio ? "bg-marca-600 text-white" : "text-slate-700 hover:bg-slate-100"}`}>{a}</button>
            ))}
          </div>
        )}
      </PanelFlotante>
    </div>
  );
}
