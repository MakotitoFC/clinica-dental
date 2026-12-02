"use client";

import { X } from "lucide-react";
import { useEffect } from "react";

/** Panel lateral deslizable (ficha de cita, formulario, recordatorios). Se cierra con Esc o al tocar el fondo. */
export function Panel({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar]);

  return (
    <div className="no-imprimir fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onCerrar} aria-hidden />
      <aside role="dialog" aria-label={titulo} className="relative flex h-full w-full flex-col bg-white shadow-xl sm:w-[420px]">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4">
          <h2 className="text-[14px] font-bold text-slate-900">{titulo}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">
            <X size={18} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </aside>
    </div>
  );
}

export const campo =
  "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[13px] font-normal text-slate-900 outline-none focus:border-marca-500 focus:ring-2 focus:ring-marca-100";
export const etiqueta = "block text-[12px] font-semibold text-slate-700";
export const botonPrimario =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-marca-600 px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-marca-700 disabled:opacity-50";
export const botonBorde =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50";
