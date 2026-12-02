"use client";

import { aMin, type Bloque } from "@/lib/horario";

const DIAS = [["LUN", "Lunes"], ["MAR", "Martes"], ["MIÉ", "Miércoles"], ["JUE", "Jueves"], ["VIE", "Viernes"], ["SÁB", "Sábado"], ["DOM", "Domingo"]] as const;
const TONOS = ["#0f766e", "#0d9488", "#0ab4d6", "#0284c7", "#0369a1", "#22d3ee", "#0b83ac"];

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const horasTexto = (min: number) => (Number.isInteger(min / 60) ? `${min / 60}h` : `${(min / 60).toFixed(1)}h`);

/**
 * Línea de tiempo semanal del horario de atención (una fila por día, barras por bloque).
 * El horario del consultorio es el mismo todos los días, así que todas las filas muestran los mismos bloques;
 * se actualiza al instante mientras se editan los bloques.
 */
export function LineaHorario({ bloques }: { bloques: Bloque[] }) {
  const validos = bloques
    .map((b) => ({ ini: aMin(b.inicio), fin: aMin(b.fin) }))
    .filter((b) => Number.isFinite(b.ini) && Number.isFinite(b.fin) && b.fin > b.ini)
    .sort((a, b) => a.ini - b.ini);

  if (validos.length === 0) return <p className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center text-[13px] text-slate-400">Agregue al menos un bloque válido para ver el horario.</p>;

  const desde = Math.max(0, Math.floor(validos[0].ini / 60) * 60 - 60);
  const hasta = Math.min(24 * 60, Math.ceil(validos[validos.length - 1].fin / 60) * 60 + 60);
  const total = hasta - desde;
  const pct = (m: number) => ((m - desde) / total) * 100;
  const ticks: number[] = [];
  for (let m = Math.ceil(desde / 120) * 120; m <= hasta; m += 120) ticks.push(m);
  const porDia = validos.reduce((t, b) => t + (b.fin - b.ini), 0);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="overflow-x-auto">
        <div style={{ minWidth: 560 }}>
          {/* Eje de horas */}
          <div className="relative ml-14 h-6 text-[11px] font-medium text-slate-400">
            {ticks.map((m) => (
              <span key={m} className="absolute -translate-x-1/2" style={{ left: `${pct(m)}%` }}>{hhmm(m)}</span>
            ))}
          </div>

          <div className="space-y-2">
            {DIAS.map(([corto, largo], i) => (
              <div key={corto} className="flex items-center gap-2">
                <div className="w-12 shrink-0 text-right leading-tight" title={largo}>
                  <p className="text-[12px] font-bold text-slate-800">{corto}</p>
                  <p className="text-[10.5px] text-slate-400">{horasTexto(porDia)}</p>
                </div>
                <div className="relative h-10 flex-1 overflow-hidden rounded-xl bg-slate-50">
                  {ticks.map((m) => <span key={m} className="absolute inset-y-0 w-px bg-slate-100" style={{ left: `${pct(m)}%` }} />)}
                  {validos.map((b, k) => {
                    const ancho = pct(b.fin) - pct(b.ini);
                    return (
                      <div key={k} className="absolute inset-y-[3px] flex items-center justify-between rounded-lg px-2.5 text-[10.5px] font-bold text-white"
                        style={{ left: `${pct(b.ini)}%`, width: `${ancho}%`, background: TONOS[i % TONOS.length] }}>
                        <span>{hhmm(b.ini)}</span>
                        {ancho > 14 && <span className="font-semibold opacity-90">{horasTexto(b.fin - b.ini)}</span>}
                        <span>{hhmm(b.fin)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between text-[11.5px] text-slate-400">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-marca-500" /> Horas de atención</span>
        <span>{hhmm(desde)} — {hhmm(hasta)}</span>
      </div>
    </section>
  );
}
