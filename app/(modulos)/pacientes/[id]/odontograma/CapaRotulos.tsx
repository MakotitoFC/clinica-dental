"use client";

import { infoPieza, puntoRecuadro } from "@/lib/odontograma/geometria";
import { HALLAZGO_POR_CODIGO, hex } from "@/lib/odontograma/nomenclaturaMinsa";
import type { HallazgoFila } from "@/lib/odontograma/tipos";
import { ESTILO_CAPA } from "./CapaSimbolos";

const PAD_X = 20;
const PAD_TOP = 40;
const VB = { x: -PAD_X, y: -PAD_TOP, w: 409 + 2 * PAD_X, h: 694 + 2 * PAD_TOP };
const corto = (t: string, n = 15) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/**
 * Rótulos opcionales: una etiqueta con el nombre del hallazgo junto a cada pieza que tiene registros
 * (si hay varios, el primero y «+n»). Se dibuja sobre la misma capa y escala que los símbolos de la NTS.
 */
export function CapaRotulos({ hallazgos }: { hallazgos: HallazgoFila[] }) {
  const porPieza = new Map<number, HallazgoFila[]>();
  for (const h of hallazgos) porPieza.set(h.pieza_fdi, [...(porPieza.get(h.pieza_fdi) ?? []), h]);

  return (
    <svg viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`} style={ESTILO_CAPA} aria-hidden="true">
      {[...porPieza.entries()].map(([fdi, lista]) => {
        const info = infoPieza(fdi);
        const def = HALLAZGO_POR_CODIGO[lista[0].codigo_nts];
        if (!info || !def) return null;
        const [x, y] = puntoRecuadro(info, 30);
        const c = hex(lista[0].color);
        const texto = `${corto(def.nombre)}${lista.length > 1 ? ` +${lista.length - 1}` : ""}`;
        const w = texto.length * 5.4 + 12;
        return (
          <g key={fdi}>
            <rect x={x - w / 2} y={y - 8} width={w} height={16} rx={8} fill="#fff" stroke={c} strokeWidth={1.2} />
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={8.5} fontWeight={700} fill={c}>{texto}</text>
          </g>
        );
      })}
    </svg>
  );
}
