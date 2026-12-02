"use client";

import { ChevronLeft, Eraser, FileSignature, Filter, Info, Lock, Plus, Printer, RotateCcw, Save, Tag, Trash2, TriangleAlert, X, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { formatearFecha } from "@/lib/formato";
import { denticionDePieza, piezasDe, sonAdyacentes, tramoArco, type Denticion } from "@/lib/odontograma/geometria";
import {
  CATEGORIAS, HALLAZGOS_NTS, HALLAZGO_POR_CODIGO, SUPERFICIES, estadoForzado, hex, siglaVisible, type Estado,
} from "@/lib/odontograma/nomenclaturaMinsa";
import type { EpisodioFila, ProcedimientoCulminado } from "@/lib/odontograma/tipos";
import {
  agregarHallazgo, culminarEpisodio, eliminarHallazgo, firmarOdontograma, guardarTextos, iniciarEpisodio,
  type Resultado,
} from "./actions";
import { Membrete } from "@/components/documentos/Documento";
import type { DatosMembrete } from "@/lib/membrete";
import { OdontogramaMinsa } from "./OdontogramaMinsa";
import { IconoDiente } from "@/components/ui/IconoDiente";
import { Modal } from "@/components/Modal";
import { DatePicker } from "@/components/ui/DatePicker";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/Toast";
import { Pildora } from "@/components/ui/Tabla";

type Tipo = "inicial" | "evolucion";

const campo =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] font-normal outline-none focus:border-marca-500 focus:ring-2 focus:ring-marca-100 read-only:bg-slate-50";
const etiqueta = "block text-[12px] font-semibold text-slate-700";
const btnPrimario =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-marca-600 px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-marca-700 disabled:opacity-50";
const btnBorde =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50";

function Segmentado<T extends string>({ valor, opciones, onChange }: { valor: T; opciones: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex w-full overflow-hidden rounded-lg border border-slate-300 bg-white text-[12.5px] font-semibold">
      {opciones.map(([v, t]) => (
        <button key={v} onClick={() => onChange(v)} aria-pressed={valor === v}
          className={`flex-1 px-3 py-1.5 ${valor === v ? "bg-marca-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}>{t}</button>
      ))}
    </div>
  );
}

function Tarjeta({ titulo, children, className = "" }: { titulo?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 ${className}`}>
      {titulo && <h3 className="mb-3 text-[13px] font-bold text-slate-900">{titulo}</h3>}
      {children}
    </section>
  );
}

/** Anillo de progreso para las tarjetas de resumen. */
function Anillo({ pct, color }: { pct: number; color: string }) {
  const r = 15, c = 2 * Math.PI * r;
  return (
    <svg width="42" height="42" viewBox="0 0 40 40" className="shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="20" cy="20" r={r} fill="none" stroke="currentColor" strokeWidth="5" className="text-slate-200" />
      <circle cx="20" cy="20" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} />
    </svg>
  );
}

/** Ubicación de una pieza a partir de su número FDI (cuadrantes 1-4 permanentes y 5-8 deciduos). */
function ubicacion(fdi: number) {
  const q = Math.floor(fdi / 10);
  const superior = q === 1 || q === 2 || q === 5 || q === 6;
  const derecha = q === 1 || q === 4 || q === 5 || q === 8;
  return { arcada: superior ? "Superior" : "Inferior", lado: derecha ? "derecha" : "izquierda", cuadrante: q };
}

export function EditorOdontograma({
  paciente, episodios, procedimientos, puedeEditar = true, membrete,
}: {
  membrete: DatosMembrete;
  paciente: { id: string; nombre: string; dni: string };
  episodios: EpisodioFila[];
  procedimientos: ProcedimientoCulminado[];
  /** false para el asistente: solo lectura (el odontólogo registra y firma). */
  puedeEditar?: boolean;
}) {
  const activo = episodios.find((e) => e.estado === "activo") ?? null;
  const [episodioId, setEpisodioId] = useState<string | null>((activo ?? episodios[0])?.id ?? null);
  const [filtroEstado, setFiltroEstado] = useState<"" | "activo" | "culminado">("");
  const [filtroFecha, setFiltroFecha] = useState("");
  const [tipo, setTipo] = useState<Tipo>("inicial");
  const [denticion, setDenticion] = useState<Denticion>("adulto");
  const [pieza, setPieza] = useState<number | null>(null);
  const [reinicio, setReinicio] = useState(0);
  const [filtro, setFiltro] = useState(""); //   código NTS; vacío = todos
  const [zoom, setZoom] = useState(0.8);
  const [rotulos, setRotulos] = useState(false);
  const [panel, setPanel] = useState<"registros" | "notas">("registros");
  const [registrando, setRegistrando] = useState(false);
  const [cajon, setCajon] = useState(false);
  const arrastreCajon = useRef<number | null>(null);
  const [filtrando, setFiltrando] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const { notificar } = useToast();

  const episodio = episodios.find((e) => e.id === episodioId) ?? null;
  // Tres selectores: estado y fecha acotan la lista; el episodio se elige entre los que quedan
  const candidatos = episodios.filter((e) => (!filtroEstado || e.estado === filtroEstado) && (!filtroFecha || e.fecha_inicio.slice(0, 10) === filtroFecha));
  const odonto = episodio ? (tipo === "inicial" ? episodio.inicial : episodio.evolucion) : null;
  const editable = puedeEditar && !!episodio && episodio.estado === "activo" && odonto?.estado === "borrador";

  // Formulario de hallazgo
  const [codigo, setCodigo] = useState("");
  const [estado, setEstado] = useState<Estado | null>(null);
  const [superficies, setSuperficies] = useState<string[]>([]);
  const [fin, setFin] = useState<number | null>(null);
  const [zona, setZona] = useState<"corona" | "raiz">("corona");
  const [descripcion, setDescripcion] = useState("");
  const [planDetalle, setPlanDetalle] = useState("");
  const [esp, setEsp] = useState<string | null>(null);
  const [obs, setObs] = useState<string | null>(null);

  const def = codigo ? HALLAZGO_POR_CODIGO[codigo] : null;
  const forzado = def ? estadoForzado(def) : null;
  const estadoEfectivo = forzado ?? estado;
  const todos = odonto?.hallazgos ?? [];
  const hallazgos = filtro ? todos.filter((h) => h.codigo_nts === filtro) : todos;
  const codigosPresentes = useMemo(() => [...new Set(todos.map((h) => h.codigo_nts))], [todos]);
  const resumen = useMemo(() => {
    const piezas = new Set<number>();
    for (const h of todos) { piezas.add(h.pieza_fdi); if (h.pieza_fdi_fin) piezas.add(h.pieza_fdi_fin); }
    const rojos = todos.filter((h) => h.color === "rojo").length;
    return { piezas: piezas.size, rojos, azules: todos.length - rojos };
  }, [todos]);
  const piezasDeLaDenticion = useMemo(() => piezasDe(denticion), [denticion]);

  function ejecutar(fn: () => Promise<Resultado>, exito?: string, despues?: () => void) {
    iniciar(async () => {
      const r = await fn();
      if (r.ok) {
        if (exito) notificar("ok", exito);
        despues?.();
      } else notificar("error", "No se pudo completar", r.error);
    });
  }

  function limpiarFormulario() {
    setCodigo(""); setEstado(null); setSuperficies([]); setFin(null); setZona("corona");
    setDescripcion(""); setPlanDetalle(""); setPieza(null); setFiltro(""); setReinicio((n) => n + 1);
  }

  function elegirProcedimiento(id: string) {
    setPlanDetalle(id);
    const p = procedimientos.find((x) => x.id === id);
    if (p?.pieza_fdi) {
      setPieza(p.pieza_fdi);
      setDenticion(denticionDePieza(p.pieza_fdi));
      setSuperficies(p.superficies ?? []);
    }
  }

  function agregar() {
    if (!odonto || !pieza || !codigo) return;
    ejecutar(
      () => agregarHallazgo(paciente.id, odonto.id, {
        pieza_fdi: pieza, pieza_fdi_fin: fin, superficies: superficies as never, zona: codigo === "FRA" ? zona : null,
        codigo_nts: codigo, estado: estadoEfectivo, descripcion: descripcion.trim() || null,
        plan_detalle_id: tipo === "evolucion" ? planDetalle || null : null,
      }),
      "Registro agregado al odontograma.",
      () => { limpiarFormulario(); setRegistrando(false); },
    );
  }

  const panelActivo = panel;

  // Estado del registro visible: aviso emergente al abrir el odontograma o cambiar de episodio / tipo
  const claveEstado = `${episodioId}|${tipo}|${odonto?.estado}|${episodio?.estado}`;
  useEffect(() => {
    if (episodio?.estado === "culminado") notificar("bloqueo", "Episodio culminado", "Solo lectura: no admite nuevos registros.");
    else if (odonto?.estado === "firmado") {
      notificar("bloqueo", `Firmado por ${odonto.firmado_por_nombre ?? "—"}`,
        `${formatearFecha(odonto.firmado_en)}.${tipo === "inicial" ? " Bloqueado e inalterable: no admite enmiendas ni tachaduras (NTS 150, 4.8)." : ""}`, 7000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveEstado]);

  const puedeAgregar =
    editable && !!pieza && !!def && !!estadoEfectivo &&
    (def.nivel === "pieza" || superficies.length > 0) &&
    (!def.rango || !!fin) && (tipo === "inicial" || !!planDetalle);

  if (episodios.length === 0) {
    return (
      <Tarjeta className="py-10 text-center">
        <p className="mb-3 text-[13px] text-slate-600">Este paciente aún no tiene odontograma.</p>
        {puedeEditar ? (
          <button disabled={pendiente} className={btnPrimario} onClick={() => ejecutar(() => iniciarEpisodio(paciente.id))}>
            <Plus size={16} /> Iniciar episodio de tratamiento
          </button>
        ) : (
          <p className="text-[12px] text-slate-400">Lo registra el odontólogo.</p>
        )}
      </Tarjeta>
    );
  }

  return (
    <div className="space-y-4">
      {/* Encabezado solo para impresión */}
      <div className="hidden print:block">
        <Membrete datos={membrete} />
        <h2 className="mt-3 font-serif text-[18px] font-bold italic">Odontograma {tipo === "inicial" ? "inicial" : "de evolución"}</h2>
        <p className="text-[12.5px]"><span className="font-semibold">Paciente:</span> {paciente.nombre} · <span className="font-semibold">DNI</span> {paciente.dni} · NTS N.° 150-MINSA/2019/DGIESP</p>
      </div>


      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_28rem]">
        {/* IZQUIERDA: resumen y acceso a la dentadura */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 xl:sticky xl:top-16 xl:self-start">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-bold text-slate-900">{tipo === "inicial" ? "Odontograma inicial" : "Odontograma de evolución"}</h3>
              <p className="text-[12px] text-slate-500">{tipo === "inicial" ? "Hallazgos del primer examen" : "Procedimientos culminados"}</p>
            </div>
            <Pildora tono={odonto?.estado === "firmado" ? "gris" : "ambar"}>{odonto?.estado === "firmado" ? "Firmado" : "Borrador"}</Pildora>
          </div>
          <div>
        <section>
          {/* Contenedor de tamaño FIJO: el dibujo se acerca o aleja dentro; las herramientas flotan solo dentro de este recuadro */}
          <div className="relative">
            <div className="h-[42rem] w-full overflow-auto rounded-xl border border-slate-200 bg-white print:h-auto print:overflow-visible">
              <div className="flex min-w-full justify-center px-6 pb-3 pt-32" style={{ zoom }}>
                <OdontogramaMinsa hallazgos={hallazgos} denticion={denticion} activa={pieza}
                  soloLectura={false} claveReinicio={reinicio} rotulos={rotulos}
                  onSeleccion={(p) => { setPieza(p); if (p) setFin(null); }} />
              </div>
            </div>
            {/* Lados del paciente, a cada costado del contenedor */}
            <span aria-hidden className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-[10.5px] font-bold tracking-[0.2em] text-slate-400"
              style={{ writingMode: "vertical-rl", transform: "translateY(-50%) rotate(180deg)" }}>DERECHA</span>
            <span aria-hidden className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[10.5px] font-bold tracking-[0.2em] text-slate-400"
              style={{ writingMode: "vertical-rl" }}>IZQUIERDA</span>
            <div className="no-imprimir pointer-events-none absolute inset-x-0 top-3 flex flex-col-reverse items-center gap-2 px-2">
              {filtrando && (
                <div className="pointer-events-auto max-h-48 w-64 overflow-y-auto rounded-2xl bg-slate-900/95 p-1.5 text-[12.5px] text-white shadow-xl">
                  {[["", "Todos los hallazgos"] as const, ...codigosPresentes.map((c) => [c, HALLAZGO_POR_CODIGO[c]?.nombre ?? c] as const)].map(([c, nombre]) => (
                    <button key={c || "todos"} type="button" onClick={() => { setFiltro(c); setFiltrando(false); }}
                      className={`block w-full rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/10 ${filtro === c ? "bg-white/15 font-semibold" : ""}`}>{nombre}</button>
                  ))}
                </div>
              )}
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-0.5 rounded-full bg-slate-900/90 px-2 py-1.5 shadow-xl">
                {editable && (
                  <button type="button" onClick={() => setRegistrando(true)} title="Registrar hallazgo"
                    className="mr-1 flex h-9 items-center gap-1.5 rounded-full bg-marca-500 px-3.5 text-[12.5px] font-semibold text-white hover:bg-marca-400">
                    <Plus size={16} /> Registrar
                  </button>
                )}
                <button type="button" title="Filtrar por hallazgo" aria-label="Filtrar por hallazgo" aria-pressed={!!filtro || filtrando} onClick={() => setFiltrando((v) => !v)}
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-white/85 hover:bg-white/15 hover:text-white ${filtro || filtrando ? "bg-white/20" : ""}`}><Filter size={17} /></button>
                <button type="button" title="Mostrar u ocultar el nombre del hallazgo en cada pieza" aria-label="Rótulos" aria-pressed={rotulos} onClick={() => setRotulos((r) => !r)}
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-white/85 hover:bg-white/15 hover:text-white ${rotulos ? "bg-white/20" : ""}`}><Tag size={17} /></button>
                <span className="mx-1 h-5 w-px bg-white/20" aria-hidden />
                <button type="button" title="Reducir" aria-label="Reducir" disabled={zoom <= 0.6} onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 hover:bg-white/15 hover:text-white disabled:opacity-30"><ZoomOut size={17} /></button>
                <span className="w-11 text-center text-[11.5px] font-semibold text-white/80">{Math.round(zoom * 100)}%</span>
                <button type="button" title="Ampliar" aria-label="Ampliar" disabled={zoom >= 1.6} onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.2).toFixed(1)))}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 hover:bg-white/15 hover:text-white disabled:opacity-30"><ZoomIn size={17} /></button>
                <span className="mx-1 h-5 w-px bg-white/20" aria-hidden />
                <button type="button" title="Restablecer zoom, filtro y selección" aria-label="Restablecer"
                  onClick={() => { setFiltro(""); setFiltrando(false); setZoom(0.8); setRotulos(false); setPieza(null); setReinicio((n) => n + 1); }}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 hover:bg-white/15 hover:text-white"><RotateCcw size={17} /></button>
                <span className="group relative">
                  <button type="button" aria-label="Leyenda de colores" className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 hover:bg-white/15 hover:text-white focus:bg-white/15"><Info size={17} /></button>
                  <span role="tooltip" className="pointer-events-none absolute right-0 top-11 hidden w-52 space-y-1.5 rounded-2xl bg-slate-900/95 px-3.5 py-2.5 text-[12px] text-white/90 shadow-xl group-focus-within:block group-hover:block">
                    <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: hex("azul") }} />Buen estado / no patológico</span>
                    <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: hex("rojo") }} />Mal estado / patológico</span>
                  </span>
                </span>
              </div>
            </div>
          </div>
          {!editable && (
            <div className="no-imprimir mt-3 w-full rounded-xl bg-slate-100 px-3 py-2.5 text-[12px] text-slate-700">
              <p className="flex items-start gap-1.5">
                <Lock size={14} className="mt-0.5 shrink-0" />
                <span>
                  {!puedeEditar
                    ? "Solo lectura: lo registra el odontólogo. Toque una pieza para ver sus hallazgos."
                    : episodio?.estado === "culminado"
                      ? "Episodio culminado: solo lectura. Toque una pieza para ver sus hallazgos."
                      : tipo === "inicial"
                        ? "Este odontograma inicial está firmado y bloqueado (NTS 150): no admite cambios. Toque una pieza para ver sus hallazgos; los procedimientos realizados se registran en «Evolución»."
                        : "Este odontograma está firmado. Toque una pieza para ver sus registros."}
                </span>
              </p>
              {puedeEditar && episodio?.estado === "activo" && tipo === "inicial" && (
                <button className="mt-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
                  onClick={() => { setTipo("evolucion"); limpiarFormulario(); }}>
                  Ir al odontograma de Evolución
                </button>
              )}
            </div>
          )}
        </section>
          </div>
        </section>

        <div className="space-y-4">
          <div className="no-imprimir grid gap-3 sm:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
        {pieza && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          {(
            <>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Pieza</p>
                  <p className="text-[26px] font-bold leading-none text-slate-900">{pieza}</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Posición</p>
                  <p className="text-[15px] font-bold text-slate-900">{ubicacion(pieza).arcada}</p>
                  <p className="text-[11px] text-slate-500">{ubicacion(pieza).lado} · cuadrante {ubicacion(pieza).cuadrante}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(() => {
                  const deLa = todos.filter((h) => h.pieza_fdi === pieza || h.pieza_fdi_fin === pieza);
                  if (deLa.length === 0) return <span className="text-[12px] text-slate-500">Sin hallazgos registrados.</span>;
                  return deLa.map((h) => {
                    const c = hex(h.color);
                    return <span key={h.id} className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: c + "1a", color: c, border: `1px solid ${c}55` }}>{HALLAZGO_POR_CODIGO[h.codigo_nts]?.nombre ?? h.codigo_nts}</span>;
                  });
                })()}
              </div>
            </>
          )}
        </section>
        )}
        {([
          ["Piezas con registros", resumen.piezas, piezasDeLaDenticion.length, "#016d94"],
          ["En mal estado (rojo)", resumen.rojos, todos.length, hex("rojo")],
          ["En buen estado (azul)", resumen.azules, todos.length, hex("azul")],
        ] as const).map(([titulo, valor, total, color]) => (
          <section key={titulo} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{titulo}</p>
              <p className="text-[26px] font-bold leading-none text-slate-900">{valor}<span className="text-[13px] font-medium text-slate-400"> / {total}</span></p>
            </div>

        {/* CAJÓN DE FILTROS: sale del lateral de la pantalla; se abre con la flecha (clic o arrastrando) */}
        <button type="button" aria-label={cajon ? "Cerrar filtros" : "Abrir filtros"} aria-expanded={cajon} title={cajon ? "Cerrar filtros" : "Episodio, fecha, estado, registro y dentición"}
          onPointerDown={(e) => { arrastreCajon.current = e.clientX; }}
          onPointerUp={(e) => {
            const d = e.clientX - (arrastreCajon.current ?? e.clientX);
            arrastreCajon.current = null;
            if (d < -30) setCajon(true); else if (d > 30) setCajon(false); else setCajon((v) => !v);
          }}
          onClick={(e) => e.preventDefault()}
          className="no-imprimir fixed top-36 z-40 flex h-16 w-7 touch-none items-center justify-center rounded-l-2xl bg-slate-900/35 text-white backdrop-blur-sm transition-[right,background] duration-300 hover:bg-slate-900/60"
          style={{ right: cajon ? "min(26rem, 92vw)" : 0 }}>
          <ChevronLeft size={20} className={`transition-transform duration-300 ${cajon ? "rotate-180" : ""}`} />
        </button>
        <aside aria-hidden={!cajon} aria-label="Filtros del odontograma"
          className={`no-imprimir fixed right-0 top-28 z-40 w-[26rem] max-w-[92vw] rounded-l-2xl border border-r-0 border-slate-200 bg-white shadow-2xl transition-transform duration-300 ${cajon ? "translate-x-0" : "translate-x-full"}`}>
          <div className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-bold text-slate-900">Odontograma</h2>
                <p className="text-[12px] text-slate-500">NTS N.° 150-MINSA/2019/DGIESP · azul (buen estado) y rojo (patológico)</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {puedeEditar && !activo && (
                  <button disabled={pendiente} className={btnPrimario}
                    onClick={() => ejecutar(() => iniciarEpisodio(paciente.id), "Nuevo episodio iniciado.", () => setTipo("inicial"))}>
                    <Plus size={16} /> Nuevo episodio (reingreso)
                  </button>
                )}
                <button className={btnBorde} onClick={() => window.print()}><Printer size={15} /> Imprimir</button>
              </div>
            </div>
            <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <span className={etiqueta}>Episodio de tratamiento</span>
                <Select className="mt-1.5" ariaLabel="Episodio" value={candidatos.some((e) => e.id === episodioId) ? episodioId ?? "" : ""}
                  placeholder={candidatos.length === 0 ? "Sin episodios con ese filtro" : "Seleccionar episodio…"}
                  onChange={(v) => { setEpisodioId(v); limpiarFormulario(); }}
                  opciones={candidatos.map((e) => ({ value: e.id, label: `Episodio ${episodios.length - episodios.indexOf(e)}` }))} />
              </div>
              <div>
                <span className={etiqueta}>Fecha de inicio</span>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <DatePicker className="min-w-0 flex-1" value={filtroFecha} onChange={(v) => { setFiltroFecha(v); const c = episodios.find((e) => (!filtroEstado || e.estado === filtroEstado) && (!v || e.fecha_inicio.slice(0, 10) === v)); if (c) { setEpisodioId(c.id); limpiarFormulario(); } }} />
                  {filtroFecha && (
                    <button type="button" aria-label="Quitar fecha" title="Quitar fecha" onClick={() => setFiltroFecha("")}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-400 hover:bg-slate-50 hover:text-slate-700"><X size={15} /></button>
                  )}
                </div>
              </div>
              <div>
                <span className={etiqueta}>Estado</span>
                <Select className="mt-1.5" ariaLabel="Estado del episodio" value={filtroEstado}
                  onChange={(v) => { const f = v as "" | "activo" | "culminado"; setFiltroEstado(f); const c = episodios.find((e) => (!f || e.estado === f) && (!filtroFecha || e.fecha_inicio.slice(0, 10) === filtroFecha)); if (c) { setEpisodioId(c.id); limpiarFormulario(); } }}
                  opciones={[{ value: "", label: "Todos" }, { value: "activo", label: "Activo" }, { value: "culminado", label: "Culminado" }]} />
              </div>
              <div>
                <span className={etiqueta}>Registro</span>
                <div className="mt-1.5"><Segmentado valor={tipo} onChange={(t) => { setTipo(t); limpiarFormulario(); }}
                  opciones={[["inicial", "Inicial"], ["evolucion", "Evolución"]]} /></div>
              </div>
              <div>
                <span className={etiqueta}>Dentición</span>
                <div className="mt-1.5"><Segmentado valor={denticion} onChange={(d) => { setDenticion(d); setPieza(null); setFin(null); setReinicio((n) => n + 1); }}
                  opciones={[["adulto", "Permanente"], ["infantil", "Decidua"]]} /></div>
              </div>
            </div>
          </div>
        </aside>
            <Anillo pct={total ? Math.round((valor / total) * 100) : 0} color={color} />
          </section>
        ))}
      </div>

          {/* PANEL: registros / notas, siempre en pantalla */}
          <section className="rounded-2xl border border-slate-200 bg-white">
            <div className="no-imprimir flex border-b border-slate-200 px-2" role="tablist" aria-label="Panel del odontograma">
              {([
                ["registros", `Registros (${hallazgos.length})`] as const,
                ["notas", "Notas"] as const,
              ]).map(([id, texto]) => (
                <button key={id} type="button" role="tab" aria-selected={panelActivo === id} onClick={() => setPanel(id)}
                  className={`-mb-px border-b-2 px-3.5 py-3 text-[13px] font-semibold ${panelActivo === id ? "border-marca-600 text-marca-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
                  {texto}
                </button>
              ))}
            </div>
            <div className="space-y-4 p-4 sm:p-5">
              {editable && registrando && (
            <Modal titulo={tipo === "inicial" ? "Registrar hallazgo" : "Registrar procedimiento culminado"} ancho="max-w-lg" onCerrar={() => setRegistrando(false)}>
            {(
              <div>
                <div className="space-y-3">
                  {tipo === "evolucion" && (
                    <div>
                      <span className={etiqueta}>Procedimiento culminado del plan</span>
                      <Select className="mt-1.5" value={planDetalle} onChange={elegirProcedimiento}
                        opciones={[{ value: "", label: "— seleccione —" }, ...procedimientos.map((p) => ({ value: p.id, label: `${p.procedimiento}${p.pieza_fdi ? ` (pieza ${p.pieza_fdi})` : ""}` }))]} />
                      {procedimientos.length === 0 && (
                        <span className="mt-1 flex items-center gap-1 text-[11.5px] font-normal text-amber-700">
                          <TriangleAlert size={13} /> No hay procedimientos culminados en el plan de este episodio.
                        </span>
                      )}
                    </div>
                  )}

                  <div>
                    <span className={etiqueta}>Pieza dentaria</span>
                    <Select className="mt-1.5" value={pieza === null ? "" : String(pieza)} onChange={(v) => { setPieza(v ? Number(v) : null); setFin(null); }}
                      opciones={[{ value: "", label: "— seleccione —" }, ...piezasDeLaDenticion.map((n) => ({ value: String(n), label: String(n) }))]} />
                  </div>

                  <div>
                    <span className={etiqueta}>Hallazgo (NTS 150)</span>
                    <Select className="mt-1.5" value={codigo} onChange={(v) => { setCodigo(v); setEstado(null); setSuperficies([]); setFin(null); }}
                      opciones={[
                        { value: "", label: "— seleccione —" },
                        ...CATEGORIAS.flatMap((c) => HALLAZGOS_NTS.filter((h) => h.categoria === c)
                          .map((h) => ({ value: h.codigo, label: `${h.sigla ? `${h.sigla} — ` : ""}${h.nombre}`, grupo: c }))),
                      ]} />
                  </div>

                  {def && (
                    <>
                      {forzado ? (
                        <p className="text-[13px]">
                          Color:{" "}
                          <strong style={{ color: hex(forzado === "bueno" ? "azul" : "rojo") }}>
                            {forzado === "bueno" ? "azul (buen estado / no patológico)" : "rojo (patológico / mal estado)"}
                          </strong>
                        </p>
                      ) : (
                        <fieldset>
                          <legend className={etiqueta}>Estado</legend>
                          <div className="mt-1.5 flex gap-2">
                            {([["bueno", "Buen estado", "azul"], ["malo", "Mal estado", "rojo"]] as const).map(([v, t, c]) => (
                              <button key={v} type="button" aria-pressed={estado === v} onClick={() => setEstado(v)}
                                className="rounded-lg border-2 px-3 py-1.5 text-[12.5px] font-semibold"
                                style={estado === v ? { background: hex(c), borderColor: hex(c), color: "#fff" } : { borderColor: hex(c) + "66", color: hex(c) }}>
                                {t} ({c})
                              </button>
                            ))}
                          </div>
                        </fieldset>
                      )}

                      {def.nivel === "superficie" && (
                        <fieldset>
                          <legend className={etiqueta}>Superficies</legend>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {SUPERFICIES.map((s) => {
                              const on = superficies.includes(s.clave);
                              return (
                                <button key={s.clave} type="button" aria-pressed={on} title={s.nombre}
                                  onClick={() => setSuperficies(on ? superficies.filter((x) => x !== s.clave) : [...superficies, s.clave])}
                                  className={`rounded-lg border px-2.5 py-1 text-[12.5px] font-semibold ${on ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>
                                  {s.clave} · {s.nombre}
                                </button>
                              );
                            })}
                          </div>
                        </fieldset>
                      )}

                      {def.rango && (
                        <div>
                          <span className={etiqueta}>Hasta la pieza</span>
                          <Select className="mt-1.5" value={fin === null ? "" : String(fin)} onChange={(v) => setFin(v ? Number(v) : null)}
                            opciones={[
                              { value: "", label: "— seleccione —" },
                              ...piezasDeLaDenticion
                                .filter((p) => p !== pieza && !!pieza && !!tramoArco(pieza, p) && (def.rangoTipo !== "adyacente" || sonAdyacentes(pieza, p)))
                                .map((p) => ({ value: String(p), label: String(p) })),
                            ]} />
                        </div>
                      )}

                      {def.codigo === "FRA" && (
                        <Segmentado valor={zona} onChange={setZona} opciones={[["corona", "En corona"], ["raiz", "En raíz"]]} />
                      )}

                      {def.rango && (
                        <p className="text-[11.5px] text-slate-500">
                          {def.rangoTipo === "adyacente" ? "Elija la pieza vecina." : "Elija la pieza del otro extremo (de la misma arcada)."}
                        </p>
                      )}

                      {def.pendiente && (
                        <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11.5px] text-amber-800">
                          <TriangleAlert size={13} className="mt-0.5 shrink-0" />
                          {def.pendiente}
                        </p>
                      )}
                      {(def.adaptado && (def.codigo !== "FRA" || zona === "raiz")) && (
                        <p className="rounded-lg bg-marca-50 px-2.5 py-1.5 text-[11.5px] text-marca-800">{def.adaptado}</p>
                      )}
                    </>
                  )}

                  <label className={etiqueta}>Descripción (opcional)
                    <input value={descripcion} onChange={(e) => setDescripcion(e.target.value)} maxLength={500} className={campo} />
                  </label>

                  <div className="flex gap-2">
                    <button disabled={!puedeAgregar || pendiente} onClick={agregar} className={btnPrimario}>
                      <Plus size={16} /> {pendiente ? "Guardando…" : "Agregar al odontograma"}
                    </button>
                    <button type="button" onClick={limpiarFormulario} className={btnBorde}><Eraser size={15} /> Limpiar</button>
                  </div>
                </div>
              </div>
            )}
            </Modal>
              )}
              <div className={panelActivo === "registros" ? "" : "hidden print:block"}>
            <div>
              {hallazgos.length === 0 ? (
                <p className="py-4 text-center text-[12.5px] text-slate-400">Sin registros aún.</p>
              ) : (
                <ul className="max-h-[30rem] space-y-2 overflow-y-auto overscroll-contain print:max-h-none">
                  {hallazgos.map((h) => {
                    const d = HALLAZGO_POR_CODIGO[h.codigo_nts];
                    const c = hex(h.color);
                    const piezas = h.pieza_fdi_fin ? `${h.pieza_fdi}–${h.pieza_fdi_fin}` : String(h.pieza_fdi);
                    const sigla = d ? siglaVisible(d, h.zona) || d.codigo : h.codigo_nts;
                    return (
                      <li key={h.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                        {/* Encabezado: pieza, fecha y estado */}
                        <div className="flex items-start justify-between gap-3 px-4 pt-4">
                          <div className="min-w-0">
                            <p className="text-[16px] font-bold text-slate-900">Pieza <span style={{ color: c }}>{piezas}</span></p>
                            <p className="text-[12px] text-slate-500">el {formatearFecha(h.fecha)}</p>
                            <span className="mt-2 inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                              style={{ background: c + "1a", color: c }}>
                              {h.color === "azul" ? "Buen estado" : "Patológico"}
                            </span>
                          </div>
                          {editable && (
                            <button aria-label="Quitar registro" title="Quitar registro" disabled={pendiente}
                              className="no-imprimir flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-400 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                              onClick={() => ejecutar(() => eliminarHallazgo(paciente.id, h.id))}>
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>

                        <div className="mx-4 mt-3 border-t border-slate-100" />

                        {/* Hallazgo */}
                        <div className="flex items-center gap-3 px-4 pt-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-50"><IconoDiente size={20} className="text-slate-500" /></span>
                          <p className="text-[14px] font-bold text-slate-900">{d?.nombre ?? h.codigo_nts}</p>
                        </div>

                        {/* Datos en tres columnas */}
                        <dl className="grid grid-cols-3 gap-3 px-4 pt-3 text-[12.5px]">
                          <div><dt className="font-bold text-slate-800">Piezas</dt><dd className="text-slate-600">{piezas}</dd></div>
                          <div><dt className="font-bold text-slate-800">Superficies</dt><dd className="text-slate-600">{h.superficies.length ? h.superficies.join(", ") : "—"}</dd></div>
                          <div><dt className="font-bold text-slate-800">Registró</dt><dd className="break-words text-slate-600">{h.autor}</dd></div>
                        </dl>
                        {(h.procedimiento || h.descripcion) && (
                          <div className="px-4 pt-2 text-[12px]">
                            {h.procedimiento && <p className="text-slate-600">{h.procedimiento}</p>}
                            {h.descripcion && <p className="italic text-slate-500">{h.descripcion}</p>}
                          </div>
                        )}

                        <div className="mx-4 mt-3 border-t border-slate-100" />
                        <div className="flex items-end justify-between gap-3 px-4 pb-4 pt-3">
                          <div>
                            <p className="text-[14px] font-bold text-slate-900">Símbolo</p>
                            <p className="text-[11.5px] text-slate-400">{d?.categoria ?? "NTS 150"}</p>
                          </div>
                          <span className="text-[22px] font-extrabold leading-none" style={{ color: c }}>{sigla}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

              </div>
              <div className={panelActivo === "notas" ? "" : "hidden print:block"}>
            {odonto && (
              <div>
                <div className="space-y-3">
                  {([["Especificaciones", esp ?? odonto.especificaciones ?? "", setEsp,
                      "Aclare cada hallazgo; indique aquí los exámenes auxiliares citando la pieza."],
                     ["Observaciones", obs ?? odonto.observaciones ?? "", setObs, "Hallazgos y particularidades de las especialidades."]] as const).map(([titulo, valor, set, ayuda]) => (
                    <label key={titulo} className={etiqueta}>
                      {titulo} <span className="font-normal text-slate-400">— {ayuda}</span>
                      <textarea value={valor} onChange={(e) => set(e.target.value)} rows={3} readOnly={!editable} className={`${campo} no-imprimir`} />
                      <span className="hidden whitespace-pre-wrap text-[13px] font-normal print:block">{valor}</span>
                    </label>
                  ))}
                  {editable && (
                    <button disabled={pendiente} className={`${btnBorde} no-imprimir`}
                      onClick={() => ejecutar(() => guardarTextos(paciente.id, odonto.id, esp ?? odonto.especificaciones ?? "", obs ?? odonto.observaciones ?? ""), "Textos guardados.")}>
                      <Save size={15} /> Guardar textos
                    </button>
                  )}
                </div>
              </div>
            )}

              </div>
            {puedeEditar && (editable || (activo && episodio?.id === activo.id && activo.inicial?.estado === "firmado")) && (
              <div className="no-imprimir flex flex-wrap gap-2">
                {editable && odonto && (
                  <button disabled={pendiente} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
                    onClick={() => {
                      const texto = tipo === "inicial"
                        ? "Al firmar el odontograma INICIAL quedará bloqueado e inalterable. ¿Firmar?"
                        : "¿Firmar el odontograma de evolución?";
                      if (window.confirm(texto)) ejecutar(() => firmarOdontograma(paciente.id, odonto.id), "Odontograma firmado.", limpiarFormulario);
                    }}>
                    <FileSignature size={16} /> Firmar odontograma {tipo === "inicial" ? "inicial" : "de evolución"}
                  </button>
                )}
                {activo && episodio?.id === activo.id && activo.inicial?.estado === "firmado" && (
                  <button disabled={pendiente} className={btnBorde}
                    onClick={() => {
                      if (window.confirm("¿Culminar el episodio? Un reingreso generará un nuevo odontograma inicial y de evolución."))
                        ejecutar(() => culminarEpisodio(paciente.id, activo.id), "Episodio culminado.");
                    }}>
                    Culminar episodio de tratamiento
                  </button>
                )}
              </div>
            )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
