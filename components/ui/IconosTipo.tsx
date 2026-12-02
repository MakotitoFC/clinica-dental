"use client";

import { Baby, CalendarCheck, ClipboardList, HeartPulse, Pill, ScanLine, ShieldCheck, Smile, Sparkles, Stethoscope, Syringe, TriangleAlert, type LucideIcon } from "lucide-react";
import { IconoDiente } from "./IconoDiente";

type Comp = LucideIcon | typeof IconoDiente;

/** Íconos que el administrador puede asignar a un tipo de consulta (Configuración → Tipos de cita). */
export const ICONOS_TIPO: Record<string, { nombre: string; Icono: Comp }> = {
  diente: { nombre: "Diente", Icono: IconoDiente },
  estetoscopio: { nombre: "Revisión", Icono: Stethoscope },
  jeringa: { nombre: "Anestesia", Icono: Syringe },
  alerta: { nombre: "Urgencia", Icono: TriangleAlert },
  calendario: { nombre: "Cita", Icono: CalendarCheck },
  corazon: { nombre: "Salud", Icono: HeartPulse },
  sonrisa: { nombre: "Estética", Icono: Smile },
  brillo: { nombre: "Limpieza", Icono: Sparkles },
  escudo: { nombre: "Prevención", Icono: ShieldCheck },
  ficha: { nombre: "Ficha", Icono: ClipboardList },
  pildora: { nombre: "Medicación", Icono: Pill },
  radiografia: { nombre: "Examen", Icono: ScanLine },
  bebe: { nombre: "Niños", Icono: Baby },
};

export function IconoTipo({ nombre, size = 18, className }: { nombre?: string | null; size?: number; className?: string }) {
  const { Icono } = ICONOS_TIPO[nombre ?? ""] ?? ICONOS_TIPO.diente;
  return <Icono size={size} className={className} />;
}

/** Cuadrícula de íconos para elegir uno. */
export function SelectorIcono({ valor, onChange, color = "#016d94" }: { valor: string; onChange: (v: string) => void; color?: string }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-2">
      {Object.entries(ICONOS_TIPO).map(([clave, { nombre, Icono }]) => (
        <button key={clave} type="button" title={nombre} aria-label={nombre} aria-pressed={valor === clave} onClick={() => onChange(clave)}
          className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${valor === clave ? "border-transparent text-white" : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"}`}
          style={valor === clave ? { background: color } : undefined}>
          <Icono size={19} />
        </button>
      ))}
    </div>
  );
}
