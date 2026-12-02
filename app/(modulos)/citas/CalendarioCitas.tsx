"use client";

import { Bell, CalendarOff, ChevronLeft, ChevronRight, ListRestart, Plus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { botonPrimario } from "@/components/Panel";
import { aIso, cuadriculaMes, desdeIso, fechaLarga, hoyIso, lunesDe, nombreMes, sumarDias } from "@/lib/fechas";
import { textoHorario, type Horario } from "@/lib/horario";
import { listarBloqueos, obtenerCitas, recordatoriosPendientes, type Bloqueo } from "./actions";
import { BloquearHorario, PendientesReprogramar } from "./PendientesBloqueos";
import { DetalleCita } from "./DetalleCita";
import { FormularioCita } from "./FormularioCita";
import { Recordatorios } from "./Recordatorios";
import { COLOR_ESTADO, ETIQUETA_ESTADO, type Cita, type Odontologo, type TipoCita } from "./tipos";
import { RejillaHoraria, VistaMes } from "./Vistas";
import { Select } from "@/components/ui/Select";

type Vista = "dia" | "semana" | "mes";
const VISTAS: [Vista, string][] = [["dia", "Día"], ["semana", "Semana"], ["mes", "Mes"]];

/**
 * Sin polling: las citas se piden al servidor solo cuando el usuario cambia de rango, pulsa «Actualizar»
 * o vuelve a la pestaña tras más de TTL. Los rangos ya visitados se reutilizan durante TTL.
 */
const TTL_MS = 2 * 60_000;

/** Un recordatorio está pendiente si la cita es de mañana, sigue vigente y aún no se envió. */
const esPendiente = (c: Cita, manana: string) =>
  c.fecha === manana && (c.estado === "programada" || c.estado === "confirmada") && !c.recordatorio_enviado_en;

export function CalendarioCitas({
  odontologos, tiposCita, usuarioId, esOdontologo, horario, consultorio, duracionDefecto,
}: {
  horario: Horario;
  consultorio: string;
  duracionDefecto: number;
  odontologos: Odontologo[];
  tiposCita: TipoCita[];
  usuarioId: string;
  esOdontologo: boolean;
}) {
  const unSoloDoctor = odontologos.length <= 1;
  const [vista, setVista] = useState<Vista>("semana");
  const [ancla, setAncla] = useState(() => desdeIso(hoyIso()));
  const [filtro, setFiltro] = useState<string>(esOdontologo ? usuarioId : unSoloDoctor ? odontologos[0]?.id ?? "todos" : "todos");
  const [citas, setCitas] = useState<Cita[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<Cita | null>(null);
  const [nueva, setNueva] = useState<{ fecha: string; hora: string } | null>(null);
  const [verRecordatorios, setVerRecordatorios] = useState(false);
  const [verPendientes, setVerPendientes] = useState(false);
  const [verBloqueo, setVerBloqueo] = useState(false);
  const [bloqueos, setBloqueos] = useState<Bloqueo[]>([]);
  const [pendientes, setPendientes] = useState<Cita[]>([]);
  const peticion = useRef(0);
  const cache = useRef(new Map<string, { t: number; citas: Cita[]; bloqueos: Bloqueo[] }>());

  const manana = useMemo(() => aIso(sumarDias(desdeIso(hoyIso()), 1)), []);

  const rango = useMemo(() => {
    if (vista === "dia") return { desde: aIso(ancla), hasta: aIso(ancla) };
    if (vista === "semana") { const l = lunesDe(ancla); return { desde: aIso(l), hasta: aIso(sumarDias(l, 6)) }; }
    const g = cuadriculaMes(ancla.getFullYear(), ancla.getMonth());
    return { desde: aIso(g[0]), hasta: aIso(g[41]) };
  }, [vista, ancla]);
  const clave = `${rango.desde}|${rango.hasta}`;

  const cargar = useCallback(async (forzar = false) => {
    const guardado = cache.current.get(clave);
    if (!forzar && guardado && Date.now() - guardado.t < TTL_MS) { setCitas(guardado.citas); setBloqueos(guardado.bloqueos); setCargando(false); return; }
    const n = ++peticion.current;
    setCargando(true);
    try {
      const [r, b] = await Promise.all([obtenerCitas(rango.desde, rango.hasta), listarBloqueos(rango.desde, rango.hasta)]);
      if (n !== peticion.current) return; // llegó una petición más reciente
      if (r.ok) {
        const bl = b.ok ? b.datos : [];
        cache.current.set(clave, { t: Date.now(), citas: r.datos, bloqueos: bl }); setCitas(r.datos); setBloqueos(bl); setError(null);
      } else setError(r.error);
    } catch {
      if (n === peticion.current) setError("Su sesión expiró o no tiene permiso. Vuelva a iniciar sesión.");
    }
    if (n === peticion.current) setCargando(false);
  }, [clave, rango]);

  useEffect(() => { cargar(); }, [cargar]);

  // Al volver a la pestaña tras un rato, se refresca UNA vez (no hay temporizadores).
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState !== "visible") return;
      const g = cache.current.get(clave);
      if (!g || Date.now() - g.t >= TTL_MS) cargar(true);
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [clave, cargar]);

  // Recordatorios de mañana: UNA consulta al abrir la pantalla; después se actualizan localmente.
  useEffect(() => {
    recordatoriosPendientes(manana).then((r) => { if (r.ok) setPendientes(r.datos); }).catch(() => {});
  }, [manana]);

  const visibles = useMemo(() => (filtro === "todos" ? citas : citas.filter((c) => c.odontologo_id === filtro)), [citas, filtro]);

  function mover(dir: -1 | 1) {
    setAncla((a) => (vista === "dia" ? sumarDias(a, dir) : vista === "semana" ? sumarDias(a, 7 * dir) : new Date(a.getFullYear(), a.getMonth() + dir, 1)));
  }

  function titulo() {
    if (vista === "dia") return fechaLarga(aIso(ancla));
    if (vista === "mes") return `${nombreMes(ancla.getMonth())} ${ancla.getFullYear()}`;
    const l = lunesDe(ancla), d = sumarDias(l, 6);
    return l.getMonth() === d.getMonth()
      ? `${l.getDate()} – ${d.getDate()} de ${nombreMes(d.getMonth())} ${d.getFullYear()}`
      : `${l.getDate()} ${nombreMes(l.getMonth()).slice(0, 3)} – ${d.getDate()} ${nombreMes(d.getMonth()).slice(0, 3)} ${d.getFullYear()}`;
  }

  /** Aplica un cambio ya confirmado por el servidor sin volver a consultar. */
  function aplicarCambio(reemplazar: Cita[], sel: Cita | null) {
    const mapa = new Map(citas.map((c) => [c.id, c]));
    reemplazar.forEach((c) => mapa.set(c.id, c));
    const nuevas = [...mapa.values()].filter((c) => c.fecha >= rango.desde && c.fecha <= rango.hasta);
    setCitas(nuevas);
    cache.current.clear(); // los demás rangos se pedirán de nuevo al visitarlos
    cache.current.set(clave, { t: Date.now(), citas: nuevas, bloqueos });

    if (sel) setSeleccion(sel);
    else setSeleccion((s) => (s ? reemplazar.find((c) => c.id === s.id) ?? s : s));

    setPendientes((prev) => {
      const sinCambiadas = prev.filter((p) => !reemplazar.some((c) => c.id === p.id));
      return [...sinCambiadas, ...reemplazar.filter((c) => esPendiente(c, manana))].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
    });
  }

  const dias = vista === "dia" ? [ancla] : Array.from({ length: 7 }, (_, i) => sumarDias(lunesDe(ancla), i));
  const leyenda = Object.entries(COLOR_ESTADO) as [keyof typeof COLOR_ESTADO, (typeof COLOR_ESTADO)["programada"]][];

  return (
    <div className="flex h-full flex-col">
      <header className="no-imprimir flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-1">
          <button onClick={() => setAncla(desdeIso(hoyIso()))}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50">Hoy</button>
          <button onClick={() => mover(-1)} aria-label="Anterior" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><ChevronLeft size={18} /></button>
          <button onClick={() => mover(1)} aria-label="Siguiente" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><ChevronRight size={18} /></button>
        </div>
        <p className="min-w-0 flex-1 truncate text-[14px] font-semibold capitalize text-slate-800">{titulo()}</p>

        {!unSoloDoctor && !esOdontologo && (
          <Select compacto className="w-56" ariaLabel="Filtrar por odontólogo" value={filtro} onChange={setFiltro}
            opciones={[{ value: "todos", label: "Todos los odontólogos" }, ...odontologos.map((o) => ({ value: o.id, label: o.nombre }))]} />
        )}

        <div className="flex overflow-hidden rounded-lg border border-slate-300 bg-white text-[12.5px] font-semibold">
          {VISTAS.map(([v, t]) => (
            <button key={v} onClick={() => setVista(v)} aria-pressed={vista === v}
              className={`px-3 py-1.5 ${vista === v ? "bg-marca-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}>{t}</button>
          ))}
        </div>

        <button onClick={() => cargar(true)} disabled={cargando} aria-label="Actualizar calendario" title="Actualizar (si otra persona agendó citas)"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw size={16} className={cargando ? "animate-spin" : ""} />
        </button>

        <button onClick={() => setVerRecordatorios(true)}
          className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
          aria-label="Recordatorios de mañana" title="Recordatorios de mañana">
          <Bell size={17} />
          {pendientes.length > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
              {pendientes.length > 9 ? "9+" : pendientes.length}
            </span>
          )}
        </button>

        <button onClick={() => setVerPendientes(true)} className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-[12.5px] font-semibold text-slate-600 hover:bg-slate-50" title="Citas canceladas o sin asistencia por reprogramar">
          <ListRestart size={16} /> Pendientes
        </button>
        <button onClick={() => setVerBloqueo(true)} className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-[12.5px] font-semibold text-slate-600 hover:bg-slate-50" title="Marcar horas en que el odontólogo no está disponible">
          <CalendarOff size={16} /> Bloquear
        </button>

        <button className={botonPrimario} onClick={() => setNueva({ fecha: aIso(vista === "mes" ? desdeIso(hoyIso()) : ancla), hora: "09:00" })}>
          <Plus size={16} /> Nueva cita
        </button>
      </header>

      {error && <p role="alert" className="bg-red-50 px-4 py-2 text-[12.5px] text-red-700">{error}</p>}

      <div className={`relative min-h-0 flex-1 ${cargando ? "opacity-70" : ""}`}>
        {vista === "mes" ? (
          <VistaMes anio={ancla.getFullYear()} mes={ancla.getMonth()} citas={visibles} onCita={setSeleccion}
            onDia={(d) => { setAncla(d); setVista("dia"); }} />
        ) : (
          <RejillaHoraria dias={dias} citas={visibles} horario={horario} bloqueos={filtro === "todos" ? bloqueos : bloqueos.filter((b) => b.odontologo_id === filtro)} onCita={setSeleccion}
            onCelda={(fecha, hora) => setNueva({ fecha, hora })}
            onDia={vista === "semana" ? (d) => { setAncla(d); setVista("dia"); } : undefined} />
        )}
      </div>

      <footer className="no-imprimir flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 bg-white px-4 py-2">
        {leyenda.map(([k, c]) => (
          <span key={k} className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <i className="h-2.5 w-2.5 rounded-sm" style={{ background: c.solido }} />{ETIQUETA_ESTADO[k]}
          </span>
        ))}
        <span className="ml-auto text-[11px] text-slate-400">Atención de {textoHorario(horario)}</span>
      </footer>

      {seleccion && <DetalleCita horario={horario} consultorio={consultorio} cita={seleccion} esOdontologo={esOdontologo} onCerrar={() => setSeleccion(null)} onCambio={aplicarCambio} />}
      {nueva && (
        <FormularioCita horario={horario} duracionDefecto={duracionDefecto} odontologos={odontologos} tiposCita={tiposCita} inicial={{ ...nueva, odontologoId: filtro !== "todos" ? filtro : odontologos[0]?.id ?? "" }}
          onCerrar={() => setNueva(null)} onCreada={(c) => { setNueva(null); aplicarCambio([c], c); }} />
      )}
      {verPendientes && <PendientesReprogramar consultorio={consultorio} onCerrar={() => setVerPendientes(false)} onAbrir={(c) => { setVerPendientes(false); setSeleccion(c); }} />}
      {verBloqueo && (
        <BloquearHorario odontologos={odontologos} horario={horario} consultorio={consultorio} bloqueos={bloqueos} odontologoInicial={filtro !== "todos" ? filtro : ""}
          onCerrar={() => setVerBloqueo(false)}
          onCreado={(b) => { setBloqueos((x) => [...x, b]); cache.current.delete(clave); }}
          onEliminado={(id) => { setBloqueos((x) => x.filter((b) => b.id !== id)); cache.current.delete(clave); }}
          onAbrir={(c) => { setVerBloqueo(false); setSeleccion(c); }} />
      )}
      {verRecordatorios && (
        <Recordatorios consultorio={consultorio} fecha={manana} citas={pendientes} onCerrar={() => setVerRecordatorios(false)}
          onEnviado={(id) => {
            setPendientes((p) => p.filter((c) => c.id !== id));
            setCitas((cs) => cs.map((c) => (c.id === id ? { ...c, recordatorio_enviado_en: new Date().toISOString() } : c)));
            cache.current.delete(clave);
          }} />
      )}
    </div>
  );
}
