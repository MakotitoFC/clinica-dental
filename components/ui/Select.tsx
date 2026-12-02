"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PanelFlotante } from "./PanelFlotante";

export interface OpcionSelect {
  value: string;
  label: string;
  /** Encabezado de grupo: se muestra una vez cuando cambia entre opciones consecutivas. */
  grupo?: string;
  disabled?: boolean;
}

/**
 * Selector con diseño propio (el <select> nativo no permite estilizar su lista).
 * Bordes redondeados, lista flotante con scroll, teclado (↑ ↓ Enter Esc) y campo oculto opcional (`name`) para formularios.
 */
export function Select({
  value, onChange, opciones, placeholder = "Seleccionar…", className = "", disabled = false,
  ariaLabel, name, compacto = false,
}: {
  value: string;
  onChange: (v: string) => void;
  opciones: OpcionSelect[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
  name?: string;
  /** Altura reducida (filtros en barras de herramientas). */
  compacto?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(-1);
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const actual = opciones.find((o) => o.value === value);

  // Al abrir: la opción seleccionada queda activa y visible
  useEffect(() => {
    if (!abierto) return;
    setActiva(Math.max(0, opciones.findIndex((o) => o.value === value)));
    requestAnimationFrame(() => lista.current?.querySelector<HTMLElement>('[data-sel="true"]')?.scrollIntoView({ block: "center" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  useEffect(() => {
    if (abierto && activa >= 0) lista.current?.querySelector<HTMLElement>(`[data-i="${activa}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activa, abierto]);

  function elegir(o: OpcionSelect) {
    if (o.disabled) return;
    onChange(o.value);
    setAbierto(false);
    boton.current?.focus();
  }

  function tecla(e: React.KeyboardEvent) {
    if (disabled) return;
    if (!abierto && ["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); setAbierto(true); return; }
    if (!abierto) return;
    const paso = (d: 1 | -1) => {
      let i = activa;
      do { i = (i + d + opciones.length) % opciones.length; } while (opciones[i]?.disabled && i !== activa);
      setActiva(i);
    };
    if (e.key === "ArrowDown") { e.preventDefault(); paso(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); paso(-1); }
    else if (e.key === "Enter") { e.preventDefault(); if (opciones[activa]) elegir(opciones[activa]); }
    else if (e.key === "Tab") setAbierto(false);
  }

  return (
    <div className={className}>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={boton}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        onClick={() => setAbierto((a) => !a)}
        onKeyDown={tecla}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white text-left outline-none transition-colors hover:border-slate-400 focus:border-marca-500 focus:ring-2 focus:ring-marca-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 ${
          compacto ? "h-8 px-2.5 text-[12px]" : "h-10 px-3 text-[13px]"}`}
      >
        <span className={`truncate ${actual ? "text-slate-800" : "text-slate-400"}`}>{actual?.label ?? placeholder}</span>
        <ChevronDown size={16} className={`shrink-0 text-slate-400 transition-transform ${abierto ? "rotate-180" : ""}`} />
      </button>

      <PanelFlotante ancla={boton} abierto={abierto} onCerrar={() => setAbierto(false)} anchoIgual className="flex flex-col">
        <div ref={lista} role="listbox" className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
          {opciones.length === 0 && <p className="px-3 py-2 text-[12.5px] text-slate-400">Sin opciones</p>}
          {opciones.map((o, i) => {
            const nuevoGrupo = o.grupo && o.grupo !== opciones[i - 1]?.grupo;
            const sel = o.value === value;
            return (
              <div key={`${o.value}-${i}`}>
                {nuevoGrupo && <p className="px-3 pb-1 pt-2 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">{o.grupo}</p>}
                <button
                  type="button"
                  role="option"
                  aria-selected={sel}
                  data-sel={sel}
                  data-i={i}
                  disabled={o.disabled}
                  onMouseEnter={() => setActiva(i)}
                  onClick={() => elegir(o)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    sel ? "font-semibold text-marca-700" : "text-slate-700"} ${i === activa ? "bg-marca-50" : "hover:bg-slate-50"}`}
                >
                  <span className="truncate">{o.label}</span>
                  {sel && <Check size={14} className="shrink-0 text-marca-600" />}
                </button>
              </div>
            );
          })}
        </div>
      </PanelFlotante>
    </div>
  );
}
