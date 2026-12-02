"use client";

import { useEffect, useMemo, useState } from "react";
import { DIAS_CORTOS, aIso, aMinutos, cuadriculaMes, hora12, hoyIso } from "@/lib/fechas";
import { bloquesEnMinutos, type Horario } from "@/lib/horario";
import { COLOR_ESTADO, type Cita } from "./tipos";

const ALTO_HORA = 56; // px por hora de atención
const ALTO_DESCANSO = 30; // px de cada franja de descanso entre bloques (comprimida)

const NOMBRE_CORTO = (nombre: string) => {
  const [apellidos, nombres] = nombre.split(",").map((s) => s.trim());
  return `${(nombres ?? "").split(" ")[0]} ${(apellidos ?? "").split(" ")[0]}`.trim();
};

interface Parte { inicio: number; fin: number; y0: number; alto: number }
interface Disposicion { partes: Parte[]; total: number }

/** Reparte el alto de la rejilla entre los bloques de atención; los descansos se comprimen a una franja fija. */
function disponer(h: Horario): Disposicion {
  let y = 0;
  const bloques = bloquesEnMinutos(h);
  const partes = bloques.map((b, i) => {
    const alto = ((b.fin - b.inicio) / 60) * ALTO_HORA;
    const p = { ...b, y0: y, alto };
    y += alto + (i < bloques.length - 1 ? ALTO_DESCANSO : 0);
    return p;
  });
  return { partes, total: y };
}

/** Minuto del día -> píxel vertical. Los descansos se comprimen; fuera del horario se ajusta al borde. */
function posY(d: Disposicion, min: number): number {
  const { partes, total } = d;
  if (min <= partes[0].inicio) return 0;
  for (let i = 0; i < partes.length; i++) {
    const p = partes[i], sig = partes[i + 1];
    if (min <= p.fin) return p.y0 + ((min - p.inicio) / 60) * ALTO_HORA;
    if (sig && min < sig.inicio) return p.y0 + p.alto + ((min - p.fin) / (sig.inicio - p.fin)) * ALTO_DESCANSO;
  }
  return total;
}

/** Píxel vertical -> minuto del día (redondeado a 15 min); null si cae en un descanso. */
function minutoDesdeY(d: Disposicion, y: number): number | null {
  for (const p of d.partes) if (y >= p.y0 && y < p.y0 + p.alto) return p.inicio + Math.floor(((y - p.y0) / ALTO_HORA) * 4) * 15;
  return null;
}

/**
 * Línea de la hora actual. Sin temporizador: se calcula al renderizar y se actualiza cuando la pestaña
 * vuelve a estar visible (no hay ninguna consulta ni reloj corriendo en segundo plano).
 */
function LineaAhora({ d }: { d: Disposicion }) {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const alVolver = () => document.visibilityState === "visible" && setAhora(new Date());
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => { document.removeEventListener("visibilitychange", alVolver); window.removeEventListener("focus", alVolver); };
  }, []);
  const min = ahora.getHours() * 60 + ahora.getMinutes();
  if (min < d.partes[0].inicio || min > d.partes[d.partes.length - 1].fin) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: posY(d, min) }}>
      <span className="-ml-1 h-2 w-2 shrink-0 rounded-full border-2 border-white bg-marca-600" />
      <div className="h-px flex-1 bg-marca-500/70" />
    </div>
  );
}

/** Reparte en carriles las citas que se solapan en el tiempo (por si hubiera varios odontólogos). */
function conCarriles(citas: Cita[]) {
  const orden = [...citas].sort((a, b) => aMinutos(a.hora_inicio) - aMinutos(b.hora_inicio));
  const resultado: { cita: Cita; carril: number; total: number }[] = [];
  let grupo: typeof resultado = [];
  let finGrupo = -1;
  const cerrar = () => {
    const total = Math.max(1, ...grupo.map((g) => g.carril + 1));
    grupo.forEach((g) => (g.total = total));
    resultado.push(...grupo);
    grupo = [];
  };
  const finCarril: number[] = [];
  for (const cita of orden) {
    const ini = aMinutos(cita.hora_inicio);
    if (grupo.length && ini >= finGrupo) { cerrar(); finCarril.length = 0; }
    let carril = finCarril.findIndex((f) => f <= ini);
    if (carril === -1) carril = finCarril.length;
    finCarril[carril] = ini + cita.duracion_min;
    finGrupo = Math.max(finGrupo, ini + cita.duracion_min);
    grupo.push({ cita, carril, total: 1 });
  }
  if (grupo.length) cerrar();
  return resultado;
}

const etiquetaHora = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;

/** Vista Día (1 columna) y Semana (7 columnas) sobre la misma rejilla horaria. */
export function RejillaHoraria({
  dias, citas, horario, bloqueos = [], onCelda, onCita, onDia,
}: {
  bloqueos?: { id: string; fecha: string; hora_inicio: string; hora_fin: string; motivo: string | null }[];
  dias: Date[];
  citas: Cita[];
  horario: Horario;
  onCelda: (fecha: string, hora: string) => void;
  onCita: (c: Cita) => void;
  onDia?: (d: Date) => void;
}) {
  const hoy = hoyIso();
  const disp = useMemo(() => disponer(horario), [horario]);
  const plantilla = `52px repeat(${dias.length}, minmax(${dias.length > 1 ? 110 : 200}px, 1fr))`;

  // Marcas de hora (líneas y etiquetas) dentro de cada bloque
  const marcas = disp.partes.flatMap((p) => {
    const salida: { h: number; y: number }[] = [];
    for (let h = Math.ceil(p.inicio / 60); h * 60 < p.fin; h++) salida.push({ h, y: p.y0 + ((h * 60 - p.inicio) / 60) * ALTO_HORA });
    return salida;
  });
  const descansos = disp.partes.slice(0, -1).map((p, i) => ({ y: p.y0 + p.alto, de: p.fin, a: disp.partes[i + 1].inicio }));

  return (
    <div className="h-full overflow-auto bg-white">
      <div style={{ minWidth: dias.length > 1 ? 52 + dias.length * 110 : undefined }}>
        <div className="sticky top-0 z-20 grid border-b border-slate-200 bg-white" style={{ gridTemplateColumns: plantilla }}>
          <div />
          {dias.map((d) => {
            const iso = aIso(d);
            const esHoy = iso === hoy;
            const n = citas.filter((c) => c.fecha === iso && c.estado !== "cancelada" && c.estado !== "reprogramada").length;
            return (
              <button key={iso} onClick={() => onDia?.(d)} disabled={!onDia}
                className="flex flex-col items-center gap-1 border-l border-slate-100 py-2 hover:bg-slate-50 disabled:hover:bg-white">
                <span className="text-[10px] font-semibold tracking-wide text-slate-400">{DIAS_CORTOS[(d.getDay() + 6) % 7]}</span>
                <span className={`flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-bold ${esHoy ? "bg-marca-600 text-white" : "text-slate-700"}`}>{d.getDate()}</span>
                <span className={`text-[10px] font-medium ${n ? "text-marca-600" : "text-transparent"}`}>{n ? `${n} cita${n > 1 ? "s" : ""}` : "·"}</span>
              </button>
            );
          })}
        </div>

        <div className="relative grid" style={{ gridTemplateColumns: plantilla }}>
          {/* Columna de horas */}
          <div className="relative" style={{ height: disp.total }}>
            {marcas.map(({ h, y }) => (
              <span key={h} className="absolute right-2 text-[10px] font-medium text-slate-400" style={{ top: y + 4 }}>{etiquetaHora(h)}</span>
            ))}
            {descansos.map((d) => (
              <span key={d.y} className="absolute right-2 text-[9px] font-medium text-slate-300" style={{ top: d.y + 8 }}>{Math.floor(d.de / 60)}–{Math.floor(d.a / 60)}</span>
            ))}
          </div>

          {dias.map((d) => {
            const iso = aIso(d);
            const delDia = conCarriles(citas.filter((c) => c.fecha === iso));
            return (
              <div key={iso} className="relative border-l border-slate-100" style={{ height: disp.total }}
                onClick={(e) => {
                  const min = minutoDesdeY(disp, e.clientY - e.currentTarget.getBoundingClientRect().top);
                  if (min === null) return; // descanso: no se agenda
                  onCelda(iso, `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`);
                }}>
                {marcas.map(({ h, y }) => <div key={h} className="absolute inset-x-0 border-t border-slate-100" style={{ top: y }} />)}
                {descansos.map((x) => (
                  <div key={x.y} className="pointer-events-none absolute inset-x-0 bg-slate-100/80"
                    style={{ top: x.y, height: ALTO_DESCANSO, backgroundImage: "repeating-linear-gradient(45deg, transparent 0 6px, rgba(148,163,184,.18) 6px 8px)" }} />
                ))}
                {bloqueos.filter((b) => b.fecha === iso).map((b) => {
                  const top = posY(disp, aMinutos(b.hora_inicio));
                  return (
                    <div key={b.id} className="pointer-events-none absolute inset-x-0 z-[5] flex items-center justify-center overflow-hidden bg-slate-200/70 text-[10px] font-bold tracking-wide text-slate-500"
                      style={{ top, height: Math.max(18, posY(disp, aMinutos(b.hora_fin)) - top), backgroundImage: "repeating-linear-gradient(45deg, transparent 0 6px, rgba(100,116,139,.18) 6px 8px)" }}>
                      NO DISPONIBLE{b.motivo ? ` · ${b.motivo}` : ""}
                    </div>
                  );
                })}
                {iso === hoy && <LineaAhora d={disp} />}
                {delDia.map(({ cita: c, carril, total }) => {
                  const col = COLOR_ESTADO[c.estado];
                  const ini = aMinutos(c.hora_inicio);
                  const top = posY(disp, ini);
                  const alto = Math.max(22, posY(disp, ini + c.duracion_min) - top - 2);
                  const inactiva = c.estado === "cancelada" || c.estado === "reprogramada";
                  return (
                    <button key={c.id} onClick={(e) => { e.stopPropagation(); onCita(c); }}
                      className={`absolute overflow-hidden rounded px-1.5 py-1 text-left transition-opacity hover:opacity-90 ${inactiva ? "opacity-60" : ""}`}
                      style={{ top, height: alto, left: `calc(${(carril / total) * 100}% + 2px)`, width: `calc(${100 / total}% - 4px)`, background: col.fondo, borderLeft: `3px solid ${c.tipo_color}` }}>
                      <p className={`truncate text-[11px] font-semibold leading-tight ${c.estado === "cancelada" ? "line-through" : ""}`} style={{ color: col.texto }}>{NOMBRE_CORTO(c.paciente_nombre)}</p>
                      <p className="truncate text-[10px] leading-tight opacity-80" style={{ color: col.texto }}>{hora12(c.hora_inicio)} · {c.motivo}</p>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function VistaMes({
  anio, mes, citas, onDia, onCita,
}: {
  anio: number;
  mes: number;
  citas: Cita[];
  onDia: (d: Date) => void;
  onCita: (c: Cita) => void;
}) {
  const hoy = hoyIso();
  const dias = cuadriculaMes(anio, mes);
  return (
    <div className="flex h-full flex-col overflow-auto bg-white">
      <div className="sticky top-0 z-10 grid shrink-0 grid-cols-7 border-b border-slate-200 bg-white">
        {DIAS_CORTOS.map((d) => <div key={d} className="py-2.5 text-center text-[10.5px] font-semibold tracking-wide text-slate-400">{d}</div>)}
      </div>
      <div className="grid flex-1 auto-rows-fr grid-cols-7 border-l border-t border-slate-100">
        {dias.map((d) => {
          const iso = aIso(d);
          const delMes = d.getMonth() === mes;
          const delDia = citas.filter((c) => c.fecha === iso && c.estado !== "cancelada" && c.estado !== "reprogramada")
            .sort((a, b) => aMinutos(a.hora_inicio) - aMinutos(b.hora_inicio));
          return (
            <div key={iso} onClick={() => onDia(d)}
              className={`flex min-h-[150px] cursor-pointer flex-col gap-1 overflow-hidden border-b border-r border-slate-100 p-1.5 hover:bg-slate-50 ${delMes ? "bg-white" : "bg-slate-50/60"}`}>
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-semibold ${iso === hoy ? "bg-marca-600 text-white" : delMes ? "text-slate-600" : "text-slate-300"}`}>{d.getDate()}</span>
              {delMes && delDia.slice(0, 2).map((c) => {
                const col = COLOR_ESTADO[c.estado];
                return (
                  <button key={c.id} type="button" onClick={(e) => { e.stopPropagation(); onCita(c); }}
                    className="block w-full shrink-0 rounded px-1.5 py-1 text-left hover:opacity-80" style={{ background: col.fondo, borderLeft: `3px solid ${col.solido}` }}>
                    <span className="block truncate text-[11px] font-semibold leading-tight" style={{ color: col.texto }}>{NOMBRE_CORTO(c.paciente_nombre)}</span>
                    <span className="block truncate text-[10px] leading-tight opacity-80" style={{ color: col.texto }}>{hora12(c.hora_inicio)} · {c.motivo}</span>
                  </button>
                );
              })}
              {delMes && delDia.length > 2 && (
                <button type="button" onClick={(e) => { e.stopPropagation(); onDia(d); }}
                  className="w-fit shrink-0 rounded-md px-2 py-0.5 text-[10.5px] font-semibold hover:opacity-80" style={{ background: "#dbeafe", color: "#1e5fa8" }}>
                  +{delDia.length - 2} {delDia.length - 2 === 1 ? "cita" : "citas"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
