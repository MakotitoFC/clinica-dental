"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { cloneElement, isValidElement, useEffect, useMemo, useState } from "react";

/**
 * Piezas comunes de las tablas del sistema (mismo lenguaje visual que MaraDental):
 * contenedor redondeado con borde, encabezado gris suave en mayúsculas, filas separadas con hover,
 * primera columna con icono, estados como píldoras con punto y paginación numerada.
 */

export const tabla = "w-full text-left text-[13px]";
export const thead = "border-b border-slate-200 bg-slate-50 text-slate-500";
export const th = "px-5 py-3.5 text-[11px] font-bold uppercase tracking-wide";
export const td = "px-5 py-3.5 align-middle";
export const tbody = "divide-y divide-slate-100";
export const fila = "transition-colors hover:bg-slate-50";

/** Contenedor de la tabla (+ pie con paginación). */
export function TablaCard({ children, pie, cargando = false, className = "", movil }: {
  children: React.ReactNode;
  pie?: React.ReactNode;
  cargando?: boolean;
  className?: string;
  /** Vista para pantallas pequeñas (tarjetas). Si se indica, la tabla solo se ve desde `md` y la paginación pasa a una píldora flotante. */
  movil?: React.ReactNode;
}) {
  const conVariante = (v: "escritorio" | "movil") => (isValidElement(pie) ? cloneElement(pie as React.ReactElement<{ variante?: string }>, { variante: v }) : pie);
  const tabla = (
    <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-white ${cargando ? "opacity-60" : ""} ${movil ? "hidden md:block" : ""} ${className}`}>
      <div className="overflow-x-auto">{children}</div>
      {movil ? conVariante("escritorio") : pie}
    </div>
  );
  if (!movil) return tabla;
  return (
    <>
      {tabla}
      <div className={`space-y-3 md:hidden ${cargando ? "opacity-60" : ""} ${pie ? "pb-20" : ""}`}>
        {movil}
        {conVariante("movil")}
      </div>
    </>
  );
}

/**
 * Fila de tabla en pantallas pequeñas: tarjeta con una cabecera (fecha, hora…), un separador y debajo
 * icono + título + subtítulo a la izquierda y el estado a la derecha. `pie` añade contenido (acciones, detalle).
 */
export function TarjetaMovil({ cabecera, icono, titulo, subtitulo, estado, href, onClick, pie, activa = false }: {
  cabecera: React.ReactNode;
  icono?: React.ReactNode;
  titulo: React.ReactNode;
  subtitulo?: React.ReactNode;
  estado?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  pie?: React.ReactNode;
  activa?: boolean;
}) {
  const cuerpo = (
    <>
      <div className="border-b border-slate-100 px-4 py-2.5 text-[12px] font-semibold text-slate-400">{cabecera}</div>
      <div className="flex items-center gap-3 px-4 py-3.5">
        {icono}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold text-slate-900">{titulo}</p>
          {subtitulo && <p className="truncate text-[12.5px] text-slate-500">{subtitulo}</p>}
        </div>
        {estado && <div className="shrink-0">{estado}</div>}
      </div>
    </>
  );
  const caja = `block overflow-hidden rounded-2xl border bg-white text-left ${activa ? "border-marca-400" : "border-slate-200"}`;
  return (
    <article className={caja}>
      {href ? <Link href={href} className="block">{cuerpo}</Link>
        : onClick ? <button type="button" onClick={onClick} className="block w-full text-left">{cuerpo}</button>
        : cuerpo}
      {pie && <div className="border-t border-slate-100 px-4 py-2.5">{pie}</div>}
    </article>
  );
}

export function FilaVacia({ columnas, children }: { columnas: number; children: React.ReactNode }) {
  return (
    <tr><td colSpan={columnas} className="px-6 py-12 text-center text-[13px] text-slate-500">{children}</td></tr>
  );
}

/** Icono de la primera columna (cuadro redondeado de la marca). */
export function IconoFila({ children, tono = "marca" }: { children: React.ReactNode; tono?: "marca" | "gris" | "ambar" }) {
  const c = tono === "marca" ? "bg-marca-50 text-marca-600" : tono === "ambar" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500";
  return <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${c}`}>{children}</span>;
}

const TONOS = {
  verde: { caja: "bg-emerald-50 text-emerald-700", punto: "bg-emerald-500" },
  ambar: { caja: "bg-amber-50 text-amber-700", punto: "bg-amber-500" },
  rojo: { caja: "bg-red-50 text-red-700", punto: "bg-red-500" },
  gris: { caja: "bg-slate-100 text-slate-600", punto: "bg-slate-400" },
  marca: { caja: "bg-marca-50 text-marca-700", punto: "bg-marca-500" },
} as const;

/** Estado como píldora con punto de color. */
export function Pildora({ tono, children }: { tono: keyof typeof TONOS; children: React.ReactNode }) {
  const t = TONOS[tono];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide ${t.caja}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${t.punto}`} />
      {children}
    </span>
  );
}

/** Botón de acción de fila (icono) — mismo estilo que el «ver detalle» de MaraDental. */
export const accionFila =
  "ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-marca-50 hover:text-marca-600";

/** Páginas visibles con puntos suspensivos: 1 … 4 5 6 … 12 */
function numerosDePagina(actual: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const s = new Set([1, total, actual - 1, actual, actual + 1].filter((n) => n >= 1 && n <= total));
  const orden = [...s].sort((a, b) => a - b);
  const salida: (number | "…")[] = [];
  orden.forEach((n, i) => { if (i > 0 && n - orden[i - 1] > 1) salida.push("…"); salida.push(n); });
  return salida;
}

/** Pie con «Página X de Y» y botones numerados. `pagina` empieza en 1. */
export function Paginacion({ pagina, paginas, onCambiar, total, variante = "escritorio" }: {
  pagina: number;
  paginas: number;
  onCambiar: (p: number) => void;
  total?: number;
  /** «movil»: píldora flotante sobre la barra inferior (la usa TablaCard en pantallas pequeñas). */
  variante?: "escritorio" | "movil";
}) {
  if (variante === "movil") {
    if (paginas <= 1) return null;
    return (
      <div className="fixed inset-x-0 bottom-[4.5rem] z-30 flex justify-center">
        <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1.5 shadow-lg">
          <button type="button" aria-label="Página anterior" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 disabled:opacity-30"><ChevronLeft size={16} /></button>
          {numerosDePagina(pagina, paginas).map((n, i) =>
            n === "…" ? <span key={`p${i}`} className="px-1 text-slate-400">…</span> : (
              <button key={n} type="button" onClick={() => onCambiar(n)} aria-current={n === pagina ? "page" : undefined}
                className={`flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-bold ${n === pagina ? "bg-marca-600 text-white" : "text-slate-600"}`}>{n}</button>
            ))}
          <button type="button" aria-label="Página siguiente" disabled={pagina >= paginas} onClick={() => onCambiar(pagina + 1)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 disabled:opacity-30"><ChevronRight size={16} /></button>
        </div>
      </div>
    );
  }
  if (paginas <= 1 && !total) return null;
  const boton = "flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[12.5px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3">
      <span className="whitespace-nowrap text-[12.5px] text-slate-500">
        Página {pagina} de {Math.max(1, paginas)}{typeof total === "number" ? ` · ${total.toLocaleString("es-PE")} registro${total === 1 ? "" : "s"}` : ""}
      </span>
      {paginas > 1 && (
        <div className="flex items-center gap-1.5">
          <button type="button" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)} className={boton}>
            <ChevronLeft size={15} /><span className="hidden sm:inline">Anterior</span>
          </button>
          {numerosDePagina(pagina, paginas).map((n, i) =>
            n === "…" ? (
              <span key={`p${i}`} className="flex h-8 w-8 items-center justify-center text-[12.5px] text-slate-400">…</span>
            ) : (
              <button key={n} type="button" onClick={() => onCambiar(n)} aria-current={n === pagina ? "page" : undefined}
                className={`h-8 w-8 shrink-0 rounded-lg text-[12.5px] font-semibold transition-colors ${
                  n === pagina ? "bg-slate-100 text-slate-800" : "border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                {n}
              </button>
            ),
          )}
          <button type="button" disabled={pagina >= paginas} onClick={() => onCambiar(pagina + 1)} className={boton}>
            <span className="hidden sm:inline">Siguiente</span><ChevronRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

/** Paginación en el cliente: devuelve la porción visible y se reinicia cuando cambia la lista. */
export function usePaginacion<T>(items: T[], tamano = 10) {
  const [pagina, setPagina] = useState(1);
  const paginas = Math.max(1, Math.ceil(items.length / tamano));
  useEffect(() => { setPagina(1); }, [items]);
  const visibles = useMemo(() => items.slice((pagina - 1) * tamano, pagina * tamano), [items, pagina, tamano]);
  return { pagina: Math.min(pagina, paginas), paginas, visibles, setPagina, total: items.length };
}
