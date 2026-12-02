"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

/**
 * Panel desplegable anclado a un elemento (para selectores, calendarios, etc.).
 *  - Se pinta en un portal sobre <body>: no lo recortan paneles con scroll ni tablas con overflow.
 *  - Se abre hacia abajo; si no hay espacio, hacia arriba. Se ajusta al borde de la pantalla.
 *  - Se cierra al hacer clic fuera o con Esc. Solo escucha eventos mientras está abierto (sin temporizadores).
 */
export function PanelFlotante({
  ancla, abierto, onCerrar, anchoIgual = false, className = "", children,
}: {
  ancla: RefObject<HTMLElement | null>;
  abierto: boolean;
  onCerrar: () => void;
  /** El panel mide lo mismo que el elemento de anclaje. */
  anchoIgual?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; maxH: number; ancho?: number } | null>(null);

  function calcular() {
    const a = ancla.current?.getBoundingClientRect();
    const p = panel.current;
    if (!a || !p) return;
    const margen = 8, sep = 6;
    const alto = p.offsetHeight, ancho = anchoIgual ? a.width : p.offsetWidth;
    const abajo = window.innerHeight - a.bottom - margen - sep;
    const arriba = a.top - margen - sep;
    const haciaArriba = alto > abajo && arriba > abajo;
    const maxH = Math.max(120, haciaArriba ? arriba : abajo);
    const altoFinal = Math.min(alto, maxH);
    const left = Math.min(Math.max(margen, a.left), Math.max(margen, window.innerWidth - ancho - margen));
    const top = haciaArriba ? a.top - sep - altoFinal : a.bottom + sep;
    setPos({ left, top, maxH, ancho: anchoIgual ? a.width : undefined });
  }

  useLayoutEffect(() => {
    if (!abierto) { setPos(null); return; }
    calcular();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || ancla.current?.contains(t)) return;
      onCerrar();
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    const reubicar = () => calcular();
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    window.addEventListener("resize", reubicar);
    window.addEventListener("scroll", reubicar, true);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
      window.removeEventListener("resize", reubicar);
      window.removeEventListener("scroll", reubicar, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  if (!abierto || typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={panel}
      className={`no-imprimir fixed z-[70] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl ${className}`}
      style={{
        left: pos?.left ?? 0, top: pos?.top ?? 0, width: pos?.ancho, maxHeight: pos?.maxH,
        visibility: pos ? "visible" : "hidden", // se mide antes de mostrarlo
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
