"use client";

import { useEffect, useState } from "react";

const MENSAJES = [
  "Historias clínicas y odontogramas ordenados, seguros y siempre a la mano.",
  "Su agenda de citas, recordatorios y pagos en un solo lugar.",
  "Atención de calidad con registros claros, según la norma técnica del MINSA.",
];

/** Panel decorativo del login: marca, mensaje que cambia cada 6 s con un cruce suave. */
export function PanelMarca({ nombre, logoUrl }: { nombre: string; logoUrl: string | null }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % MENSAJES.length), 6000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="relative hidden overflow-hidden bg-gradient-to-br from-marca-800 via-marca-700 to-marca-500 text-white md:flex md:flex-col md:justify-between md:p-10">
      {/* adornos */}
      <span className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10" aria-hidden />
      <span className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-white/[0.07]" aria-hidden />
      {logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" aria-hidden className="pointer-events-none absolute -right-10 top-28 w-64 opacity-[0.08] grayscale invert" />
      )}

      <div className="relative z-10 flex items-center gap-3">
        {logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white p-1.5"><img src={logoUrl} alt="" className="h-full w-full object-contain" /></span>
        )}
        <span className="text-[22px] font-bold tracking-tight">{nombre}</span>
      </div>

      {/* Mensajes en cruce suave: todos ocupan el mismo lugar y solo cambia la opacidad */}
      <div className="relative z-10 h-36 max-w-md" aria-live="polite">
        {MENSAJES.map((m, k) => (
          <p key={k} aria-hidden={k !== i}
            className={`absolute inset-x-0 top-0 text-[26px] font-medium leading-snug transition-all duration-[1400ms] ease-in-out ${k === i ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
            {m}
          </p>
        ))}
      </div>
    </div>
  );
}
