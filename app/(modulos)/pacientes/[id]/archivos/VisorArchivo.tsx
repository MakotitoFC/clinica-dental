"use client";

import {
  ArrowUpRight, Circle, Contrast, Download, Eraser, FlipHorizontal2, Hand, Maximize2, Minus, Pencil, Redo2, RotateCcw, RotateCw, Save, SunMedium, Type, Undo2, X, ZoomIn, ZoomOut,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { abrirArchivo, guardarAnotaciones, type Anotacion } from "./actions";

type Herramienta = "mover" | "lapiz" | "linea" | "flecha" | "circulo" | "texto" | "borrador";
type Proposito = Anotacion["proposito"];

/** Para qué sirve cada trazo: el propósito define el color y permite distinguirlos en la imagen. */
const PROPOSITOS: { id: Proposito; nombre: string; ayuda: string; color: string }[] = [
  { id: "hallazgo", nombre: "Hallazgo", ayuda: "Lesión o hallazgo clínico", color: "#ef4444" },
  { id: "tratar", nombre: "Por tratar", ayuda: "Zona a tratar", color: "#f59e0b" },
  { id: "referencia", nombre: "Referencia", ayuda: "Medida o línea guía", color: "#38bdf8" },
  { id: "nota", nombre: "Nota", ayuda: "Comentario", color: "#4ade80" },
];
const colorDe = (p: Proposito) => PROPOSITOS.find((x) => x.id === p)?.color ?? "#ef4444";

const HERRAMIENTAS: { id: Herramienta; nombre: string; Icono: typeof Pencil }[] = [
  { id: "mover", nombre: "Mover", Icono: Hand },
  { id: "lapiz", nombre: "Lápiz", Icono: Pencil },
  { id: "linea", nombre: "Línea", Icono: Minus },
  { id: "flecha", nombre: "Flecha", Icono: ArrowUpRight },
  { id: "circulo", nombre: "Círculo", Icono: Circle },
  { id: "texto", nombre: "Texto", Icono: Type },
  { id: "borrador", nombre: "Borrador", Icono: Eraser },
];

/** Forma geométrica de un trazo en coordenadas normalizadas (0–1 sobre la imagen). */
function Trazo({ a, vivo = false }: { a: Anotacion; vivo?: boolean }) {
  const c = colorDe(a.proposito);
  const comun = { stroke: c, strokeWidth: a.grosor, fill: "none", vectorEffect: "non-scaling-stroke" as const, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, opacity: vivo ? 0.85 : 1 };
  const [p0, p1] = [a.puntos[0], a.puntos[a.puntos.length - 1]];
  if (a.tipo === "lapiz") return <polyline {...comun} points={a.puntos.map((p) => p.join(",")).join(" ")} />;
  if (a.tipo === "linea") return <line {...comun} x1={p0[0]} y1={p0[1]} x2={p1[0]} y2={p1[1]} />;
  if (a.tipo === "flecha") {
    const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    const l = 0.03;
    const punta = [-0.45, 0.45].map((d) => `${p1[0] - l * Math.cos(ang + d)},${p1[1] - l * Math.sin(ang + d)}`);
    return (
      <g {...comun}>
        <line x1={p0[0]} y1={p0[1]} x2={p1[0]} y2={p1[1]} vectorEffect="non-scaling-stroke" />
        <polyline points={`${punta[0]} ${p1[0]},${p1[1]} ${punta[1]}`} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (a.tipo === "circulo") {
    const rx = Math.abs(p1[0] - p0[0]) / 2, ry = Math.abs(p1[1] - p0[1]) / 2;
    return <ellipse {...comun} cx={(p0[0] + p1[0]) / 2} cy={(p0[1] + p1[1]) / 2} rx={rx} ry={ry} />;
  }
  return null;
}

/**
 * Visor de archivos del paciente (estilo radiografía): barra inferior para VER (zoom, giro, espejo, invertir, brillo y contraste)
 * y barra lateral izquierda para ANOTAR (lápiz, línea, flecha, círculo, texto, borrador), con el propósito de cada trazo.
 * Las anotaciones son una capa aparte: el archivo original no se modifica. Solo el odontólogo anota.
 */
export function VisorArchivo({ id, nombre, mime, puedeAnotar = false, onCerrar }: { id: string; nombre: string; mime: string; puedeAnotar?: boolean; onCerrar: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [giro, setGiro] = useState(0);
  const [espejo, setEspejo] = useState(false);
  const [invertido, setInvertido] = useState(false);
  const [brillo, setBrillo] = useState(100);
  const [contraste, setContraste] = useState(100);
  const [ajustes, setAjustes] = useState(false);
  const [mov, setMov] = useState({ x: 0, y: 0 });
  const arrastre = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const [anotaciones, setAnotaciones] = useState<Anotacion[]>([]);
  const [rehacer, setRehacer] = useState<Anotacion[]>([]);
  const [guardadas, setGuardadas] = useState<string>("[]");
  const [herramienta, setHerramienta] = useState<Herramienta>("mover");
  const [proposito, setProposito] = useState<Proposito>("hallazgo");
  const [grosor, setGrosor] = useState(3);
  const [dibujando, setDibujando] = useState<Anotacion | null>(null);
  const [textoPendiente, setTextoPendiente] = useState<{ x: number; y: number; px: number; py: number } | null>(null);
  const [texto, setTexto] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const zona = useRef<HTMLDivElement>(null);
  const esPdf = mime === "application/pdf";
  const anotando = puedeAnotar && !esPdf;
  const transformado = giro % 360 !== 0 || espejo;
  const sinGuardar = JSON.stringify(anotaciones) !== guardadas;

  useEffect(() => {
    let vigente = true;
    abrirArchivo(id).then((r) => {
      if (!vigente) return;
      if (r.ok) { setUrl(r.url); setAnotaciones(r.anotaciones); setGuardadas(JSON.stringify(r.anotaciones)); } else setError(r.error);
    }).catch(() => vigente && setError("No se pudo abrir el archivo."));
    return () => { vigente = false; };
  }, [id]);

  function intentarCerrar() {
    if (sinGuardar && !window.confirm("Hay anotaciones sin guardar. ¿Cerrar y descartarlas?")) return;
    onCerrar();
  }
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape" && !textoPendiente) intentarCerrar(); };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  });

  const restablecer = () => { setZoom(1); setGiro(0); setEspejo(false); setInvertido(false); setBrillo(100); setContraste(100); setMov({ x: 0, y: 0 }); };
  const boton = "flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-30";

  /** Posición del puntero dentro de la imagen, de 0 a 1 (la imagen está acercada pero sin girar al anotar). */
  function punto(e: React.PointerEvent): [number, number] | null {
    const r = zona.current?.getBoundingClientRect();
    if (!r || r.width === 0) return null;
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  }

  function alPresionar(e: React.PointerEvent) {
    if (!anotando || herramienta === "mover" || transformado) {
      arrastre.current = { x: e.clientX, y: e.clientY, ox: mov.x, oy: mov.y };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }
    const p = punto(e);
    if (!p) return;
    if (herramienta === "texto") { setTextoPendiente({ x: p[0], y: p[1], px: e.clientX, py: e.clientY }); setTexto(""); return; }
    if (herramienta === "borrador") { borrarCerca(p); return; }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDibujando({ id: crypto.randomUUID().slice(0, 12), tipo: herramienta, proposito, grosor, puntos: [p] });
  }
  function alMover(e: React.PointerEvent) {
    const a = arrastre.current;
    if (a) { setMov({ x: a.ox + e.clientX - a.x, y: a.oy + e.clientY - a.y }); return; }
    if (!dibujando) return;
    const p = punto(e);
    if (!p) return;
    setDibujando((d) => (d ? { ...d, puntos: d.tipo === "lapiz" ? [...d.puntos, p].slice(-1500) : [d.puntos[0], p] } : d));
  }
  function alSoltar() {
    arrastre.current = null;
    if (dibujando && (dibujando.puntos.length > 1)) { setAnotaciones((x) => [...x, dibujando]); setRehacer([]); }
    setDibujando(null);
  }
  function borrarCerca(p: [number, number]) {
    const cerca = (a: Anotacion) => a.puntos.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.025)
      || (a.tipo !== "lapiz" && a.puntos.length > 1 && Math.hypot((a.puntos[0][0] + a.puntos[a.puntos.length - 1][0]) / 2 - p[0], (a.puntos[0][1] + a.puntos[a.puntos.length - 1][1]) / 2 - p[1]) < 0.05);
    setAnotaciones((x) => { const i = [...x].reverse().findIndex(cerca); return i < 0 ? x : x.filter((_, k) => k !== x.length - 1 - i); });
  }
  const deshacer = () => setAnotaciones((x) => { if (!x.length) return x; setRehacer((r) => [...r, x[x.length - 1]]); return x.slice(0, -1); });
  const rehacerUno = () => setRehacer((r) => { if (!r.length) return r; setAnotaciones((x) => [...x, r[r.length - 1]]); return r.slice(0, -1); });

  function confirmarTexto() {
    if (textoPendiente && texto.trim()) {
      setAnotaciones((x) => [...x, { id: crypto.randomUUID().slice(0, 12), tipo: "texto", proposito, grosor, puntos: [[textoPendiente.x, textoPendiente.y]], texto: texto.trim() }]);
      setRehacer([]);
    }
    setTextoPendiente(null);
  }
  async function guardar() {
    setGuardando(true); setAviso(null);
    const r = await guardarAnotaciones(id, anotaciones).catch(() => ({ ok: false as const, error: "No se pudo guardar." }));
    setGuardando(false);
    if (r.ok) { setGuardadas(JSON.stringify(anotaciones)); setAviso("Anotaciones guardadas"); setTimeout(() => setAviso(null), 2200); } else setAviso(r.error);
  }

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="no-imprimir fixed inset-0 z-[60] flex flex-col bg-slate-950/95 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={nombre}>
      <header className="flex items-center justify-between gap-3 px-5 py-3 text-white">
        <p className="min-w-0 truncate text-[14px] font-semibold">{nombre}</p>
        <div className="flex items-center gap-1">
          {aviso && <span role="status" className="mr-2 rounded-full bg-white/10 px-3 py-1 text-[12px]">{aviso}</span>}
          {anotando && (
            <button type="button" onClick={guardar} disabled={guardando || !sinGuardar}
              className="mr-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-marca-500 px-4 text-[12.5px] font-semibold text-white hover:bg-marca-400 disabled:opacity-40">
              <Save size={15} /> {guardando ? "Guardando…" : "Guardar anotaciones"}
            </button>
          )}
          {url && <a href={url} download={nombre} className={boton} title="Descargar el archivo original" aria-label="Descargar"><Download size={18} /></a>}
          <button type="button" onClick={intentarCerrar} className={boton} title="Cerrar" aria-label="Cerrar"><X size={20} /></button>
        </div>
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {error && <p role="alert" className="absolute inset-0 flex items-center justify-center text-[14px] text-red-300">{error}</p>}
        {!url && !error && <p className="absolute inset-0 flex items-center justify-center text-[13px] text-white/60">Cargando…</p>}
        {url && esPdf && <iframe src={url} title={nombre} className="h-full w-full bg-white" />}

        {url && !esPdf && (
          <div className={`flex h-full w-full items-center justify-center ${anotando && herramienta !== "mover" && !transformado ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
            onWheel={(e) => setZoom((z) => Math.min(5, Math.max(0.3, +(z + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2))))}
            onPointerDown={alPresionar} onPointerMove={alMover} onPointerUp={alSoltar}>
            <div ref={zona} className="relative inline-block max-h-full max-w-full transition-[filter] duration-150"
              style={{
                transform: `translate(${mov.x}px, ${mov.y}px) scale(${zoom}) rotate(${giro}deg) scaleX(${espejo ? -1 : 1})`,
                filter: `brightness(${brillo}%) contrast(${contraste}%) invert(${invertido ? 1 : 0})`,
              }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={nombre} draggable={false} className="block max-h-[calc(100dvh-9rem)] max-w-full select-none object-contain" />
              <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                {anotaciones.filter((a) => a.tipo !== "texto").map((a) => <Trazo key={a.id} a={a} />)}
                {dibujando && <Trazo a={dibujando} vivo />}
              </svg>
              {anotaciones.filter((a) => a.tipo === "texto").map((a) => (
                <span key={a.id} className="pointer-events-none absolute -translate-y-1/2 whitespace-nowrap rounded px-1.5 py-0.5 text-[12px] font-bold text-slate-950"
                  style={{ left: `${a.puntos[0][0] * 100}%`, top: `${a.puntos[0][1] * 100}%`, background: colorDe(a.proposito) }}>{a.texto}</span>
              ))}
            </div>
          </div>
        )}

        {/* Barra lateral: ANOTAR (solo el odontólogo, solo imágenes) */}
        {anotando && url && (
          <aside aria-label="Herramientas de anotación" className="absolute left-4 top-1/2 flex -translate-y-1/2 flex-col items-center gap-1 rounded-3xl bg-slate-900/90 px-1.5 py-2 shadow-xl">
            {HERRAMIENTAS.map(({ id: h, nombre: n, Icono }) => (
              <button key={h} type="button" title={n} aria-label={n} aria-pressed={herramienta === h} onClick={() => setHerramienta(h)}
                className={`${boton} ${herramienta === h ? "!bg-marca-500 text-white" : ""}`}><Icono size={17} /></button>
            ))}
            <span className="my-1 h-px w-6 bg-white/20" aria-hidden />
            {PROPOSITOS.map((p) => (
              <button key={p.id} type="button" title={`${p.nombre}: ${p.ayuda}`} aria-label={p.nombre} aria-pressed={proposito === p.id} onClick={() => setProposito(p.id)}
                className={`flex h-8 w-8 items-center justify-center rounded-full ${proposito === p.id ? "ring-2 ring-white" : "ring-1 ring-white/20"}`}>
                <i className="h-5 w-5 rounded-full" style={{ background: p.color }} />
              </button>
            ))}
            <span className="my-1 h-px w-6 bg-white/20" aria-hidden />
            <label className="flex flex-col items-center gap-1 text-[10px] text-white/70" title="Grosor del trazo">
              <input type="range" min={1} max={10} value={grosor} onChange={(e) => setGrosor(Number(e.target.value))} aria-label="Grosor"
                className="h-20 w-4 accent-[#5fb6d2]" style={{ writingMode: "vertical-lr", direction: "rtl" }} />
              {grosor}
            </label>
            <span className="my-1 h-px w-6 bg-white/20" aria-hidden />
            <button type="button" className={boton} title="Deshacer" aria-label="Deshacer" disabled={!anotaciones.length} onClick={deshacer}><Undo2 size={17} /></button>
            <button type="button" className={boton} title="Rehacer" aria-label="Rehacer" disabled={!rehacer.length} onClick={rehacerUno}><Redo2 size={17} /></button>
          </aside>
        )}

        {anotando && url && transformado && herramienta !== "mover" && (
          <p className="absolute left-20 top-3 rounded-full bg-amber-500/90 px-3 py-1 text-[11.5px] font-semibold text-slate-950">Quite el giro o el espejo para anotar (botón «Restablecer»).</p>
        )}
        {anotando && url && (
          <ul className="absolute right-4 top-3 space-y-1 rounded-2xl bg-slate-900/85 px-3 py-2 text-[11.5px] text-white/85">
            {PROPOSITOS.map((p) => (
              <li key={p.id} className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />{p.nombre}<span className="text-white/45">{anotaciones.filter((a) => a.proposito === p.id).length || ""}</span></li>
            ))}
          </ul>
        )}
        {!anotando && url && !esPdf && anotaciones.length > 0 && (
          <p className="absolute right-4 top-3 rounded-full bg-slate-900/85 px-3 py-1 text-[11.5px] text-white/85">{anotaciones.length} anotaciones del odontólogo</p>
        )}

        {/* Texto: cuadro de entrada junto al punto elegido */}
        {textoPendiente && (
          <form className="fixed z-[70] flex items-center gap-1 rounded-xl bg-white p-1.5 shadow-2xl" style={{ left: Math.min(textoPendiente.px, window.innerWidth - 280), top: Math.min(textoPendiente.py, window.innerHeight - 60) }}
            onSubmit={(e) => { e.preventDefault(); confirmarTexto(); }}>
            <input autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={120} placeholder="Escriba la nota…" aria-label="Texto de la nota"
              onKeyDown={(e) => e.key === "Escape" && setTextoPendiente(null)}
              className="w-52 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[13px] text-slate-900 outline-none focus:border-marca-500" />
            <button type="submit" className="rounded-lg bg-marca-600 px-3 py-1.5 text-[12.5px] font-semibold text-white">Agregar</button>
          </form>
        )}

        {/* Barra inferior: VER */}
        {url && !esPdf && (
          <div className="absolute inset-x-0 bottom-6 flex flex-col items-center gap-2">
            {ajustes && (
              <div className="w-64 space-y-3 rounded-2xl bg-slate-900/90 p-4 text-[12px] text-white shadow-xl">
                <label className="block">Brillo <span className="text-white/60">{brillo}%</span>
                  <input type="range" min={40} max={200} value={brillo} onChange={(e) => setBrillo(Number(e.target.value))} className="mt-1 w-full accent-[#5fb6d2]" />
                </label>
                <label className="block">Contraste <span className="text-white/60">{contraste}%</span>
                  <input type="range" min={40} max={250} value={contraste} onChange={(e) => setContraste(Number(e.target.value))} className="mt-1 w-full accent-[#5fb6d2]" />
                </label>
              </div>
            )}
            <div className="flex items-center gap-0.5 rounded-full bg-slate-900/85 px-2 py-1.5 shadow-xl">
              <button type="button" className={boton} title="Restablecer vista" aria-label="Restablecer" onClick={restablecer}><Maximize2 size={17} /></button>
              <button type="button" className={boton} title="Girar a la izquierda" aria-label="Girar a la izquierda" onClick={() => setGiro((g) => g - 90)}><RotateCcw size={17} /></button>
              <button type="button" className={boton} title="Girar a la derecha" aria-label="Girar a la derecha" onClick={() => setGiro((g) => g + 90)}><RotateCw size={17} /></button>
              <button type="button" className={`${boton} ${espejo ? "bg-white/20" : ""}`} title="Espejo" aria-label="Espejo" onClick={() => setEspejo((v) => !v)}><FlipHorizontal2 size={17} /></button>
              <button type="button" className={`${boton} ${invertido ? "bg-white/20" : ""}`} title="Invertir colores" aria-label="Invertir colores" onClick={() => setInvertido((v) => !v)}><Contrast size={17} /></button>
              <button type="button" className={`${boton} ${ajustes ? "bg-white/20" : ""}`} title="Brillo y contraste" aria-label="Brillo y contraste" onClick={() => setAjustes((v) => !v)}><SunMedium size={17} /></button>
              <span className="mx-1 h-5 w-px bg-white/20" aria-hidden />
              <button type="button" className={boton} title="Alejar" aria-label="Alejar" onClick={() => setZoom((z) => Math.max(0.3, +(z - 0.25).toFixed(2)))}><ZoomOut size={17} /></button>
              <span className="w-11 text-center text-[11.5px] font-semibold text-white/80">{Math.round(zoom * 100)}%</span>
              <button type="button" className={boton} title="Acercar" aria-label="Acercar" onClick={() => setZoom((z) => Math.min(5, +(z + 0.25).toFixed(2)))}><ZoomIn size={17} /></button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
