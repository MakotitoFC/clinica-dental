"use client";

import { useEffect, useState, useTransition } from "react";
import { piezasDe } from "@/lib/odontograma/geometria";
import { SUPERFICIES } from "@/lib/odontograma/nomenclaturaMinsa";
import type { Resultado } from "./actions";
import { DatePicker } from "@/components/ui/DatePicker";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/Toast";

export const input = "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[13px] font-normal outline-none focus:border-marca-500 focus:ring-2 focus:ring-marca-100";
export const etiqueta = "block text-[12px] font-semibold text-slate-700";
export const boton = "inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-semibold transition-colors disabled:opacity-50";
export const botonPrimario = `${boton} bg-marca-600 text-white hover:bg-marca-700`;
export const botonBorde = `${boton} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;

export const soles = (n: number | string) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(Number(n));

/** Ejecuta una Server Action mostrando estado pendiente y aviso de error/éxito. */
export function useAccion() {
  const [pendiente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ tipo: "error" | "ok"; texto: string } | null>(null);
  function ejecutar(fn: () => Promise<Resultado>, exito?: string, despues?: (r: Resultado) => void) {
    setAviso(null);
    iniciar(async () => {
      const r = await fn();
      if (r.ok) {
        if (exito) setAviso({ tipo: "ok", texto: exito });
        despues?.(r);
      } else {
        setAviso({ tipo: "error", texto: r.error });
      }
    });
  }
  return { pendiente, aviso, ejecutar };
}

/** Los avisos de las pestañas clínicas salen como toast (arriba a la derecha) en vez de una franja en la página. */
export function Aviso({ aviso }: { aviso: { tipo: "error" | "ok"; texto: string } | null }) {
  const { notificar } = useToast();
  useEffect(() => {
    if (aviso) notificar(aviso.tipo, aviso.tipo === "ok" ? "Listo" : "No se pudo completar", aviso.texto);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aviso]);
  return null;
}

export function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 className="text-[13px] font-bold text-slate-900">{titulo}</h3>
      {children}
    </section>
  );
}

/** Encabezado de cada pestaña clínica: título, descripción y la acción principal (registrar…). */
export function Encabezado({ titulo, descripcion, accion }: { titulo: string; descripcion?: string; accion?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-bold text-slate-900">{titulo}</h2>
        {descripcion && <p className="text-[12px] text-slate-500">{descripcion}</p>}
      </div>
      {accion}
    </div>
  );
}

/** Estado vacío de una pestaña. */
export function Vacio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-[13px] text-slate-500">{children}</p>;
}

/** Tarjeta de un registro del historial. */
export const tarjetaRegistro = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";

/** Pie de los formularios en modal: cancelar a la izquierda, acción principal a la derecha. */
export function PieModal({ onCerrar, children }: { onCerrar: () => void; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
      <button type="button" className={botonBorde} onClick={onCerrar}>Cancelar</button>
      {children}
    </div>
  );
}

export function SelectPieza({ valor, onChange, vacio = "— ninguna —" }: { valor: number | null; onChange: (v: number | null) => void; vacio?: string }) {
  return (
    <Select className="mt-1.5" value={valor === null ? "" : String(valor)} onChange={(v) => onChange(v ? Number(v) : null)}
      opciones={[
        { value: "", label: vacio },
        ...piezasDe("adulto").map((p) => ({ value: String(p), label: String(p), grupo: "Permanentes" })),
        ...piezasDe("infantil").map((p) => ({ value: String(p), label: String(p), grupo: "Deciduas" })),
      ]} />
  );
}

export function ChipsSuperficies({ valor, onChange }: { valor: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {SUPERFICIES.map((s) => {
        const on = valor.includes(s.clave);
        return (
          <button key={s.clave} type="button" aria-pressed={on} title={s.nombre}
            onClick={() => onChange(on ? valor.filter((x) => x !== s.clave) : [...valor, s.clave])}
            className={`rounded-lg border px-2.5 py-1 text-[12.5px] font-semibold ${on ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>
            {s.clave}
          </button>
        );
      })}
    </div>
  );
}

/** Selector múltiple de piezas FDI, agrupado por cuadrante. */
export function SelectorPiezas({ valor, onChange }: { valor: number[]; onChange: (v: number[]) => void }) {
  const alternar = (p: number) => onChange(valor.includes(p) ? valor.filter((x) => x !== p) : [...valor, p]);
  return (
    <div className="mt-1 space-y-1">
      {[1, 2, 3, 4, 5, 6, 7, 8].map((q) => (
        <div key={q} className="flex flex-wrap gap-1">
          {piezasDe(q < 5 ? "adulto" : "infantil").filter((p) => Math.floor(p / 10) === q).map((p) => (
            <button key={p} type="button" aria-pressed={valor.includes(p)} onClick={() => alternar(p)}
              className={`w-9 rounded-lg border py-1 text-[11.5px] font-semibold ${valor.includes(p) ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>
              {p}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Día (AAAA-MM-DD) de una fecha o marca de tiempo, igual que lo muestra formatearFecha. */
export const diaDe = (f: string | null | undefined) => String(f ?? "").slice(0, 10);

/** Filtro por fecha con selector de calendario (días con registros dentro del rango del primero al último). */
export function FiltroFechas({ fechas, valor, onChange }: { fechas: (string | null | undefined)[]; valor: string; onChange: (v: string) => void }) {
  const dias = [...new Set(fechas.map(diaDe).filter(Boolean))].sort();
  if (dias.length < 2) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <DatePicker className="w-52" compacto limpiable ariaLabel="Filtrar por fecha" placeholder="Fecha"
        value={valor} onChange={onChange} min={dias[0]} max={dias[dias.length - 1]} />
      {valor && !dias.includes(valor) && <span className="text-[12px] text-slate-400">Sin registros ese día.</span>}
    </div>
  );
}
