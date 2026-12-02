"use client";

import { CONTORNO_POSICION } from "@/lib/odontograma/contornosPiezas";
import {
  centroPantalla, infoPieza, normalPantalla, piezasDe, puntoRecuadro, TRANSFORM_CUADRANTE,
  type Denticion, type InfoPieza,
} from "@/lib/odontograma/geometria";
import { AZUL, DIBUJOS_APICE, DIBUJOS_RAIZ, HALLAZGO_POR_CODIGO, ROJO, hex, siglaVisible, type Dibujo } from "@/lib/odontograma/nomenclaturaMinsa";
import type { HallazgoFila } from "@/lib/odontograma/tipos";
import { tramoArco } from "@/lib/odontograma/geometria";
import { ANCHO_RAIZ, TrazoPieza, TrazosRango } from "./TrazosNts";

/** Trazos sobre una sola pieza (en su marco local) y trazos que unen varias piezas (sobre la arcada). */
const DIBUJOS_PIEZA: readonly Dibujo[] = ["sellante", "pulpotomia", "conducto", "espigo", "erupcion", "extruida", "intruida"];
const DIBUJOS_RANGO: readonly Dibujo[] = ["linea_coronas", "protesis_total", "protesis_fija", "protesis_removible", "orto_fijo", "orto_removible", "diastema", "transposicion"];

/** Margen extra del SVG para que numeración y siglas de las piezas exteriores no se corten. */
const PAD_X = 20;
const PAD_TOP = 40;
const VB = { x: -PAD_X, y: -PAD_TOP, w: 409 + 2 * PAD_X, h: 694 + 2 * PAD_TOP };
export const ESTILO_CAPA = {
  position: "absolute" as const,
  left: `${(-PAD_X / 409) * 100}%`,
  top: `${(-PAD_TOP / 694) * 100}%`,
  width: `${(VB.w / 409) * 100}%`,
  height: `${(VB.h / 694) * 100}%`,
  pointerEvents: "none" as const,
  overflow: "visible" as const,
};

const I = 0.4; // proporción de la superficie oclusal central

/** Polígono de cada superficie en el marco local de la pieza (x = hacia vestibular, y = hacia distal). */
function poligono(superficie: string, a: number, b: number): string | null {
  const pts: Record<string, number[][]> = {
    V: [[I * a, -I * b], [a, -b], [a, b], [I * a, I * b]],
    P: [[-I * a, -I * b], [-a, -b], [-a, b], [-I * a, I * b]],
    M: [[-I * a, -I * b], [I * a, -I * b], [a, -b], [-a, -b]],
    D: [[-I * a, I * b], [I * a, I * b], [a, b], [-a, b]],
    O: [[-I * a, -I * b], [I * a, -I * b], [I * a, I * b], [-I * a, I * b]],
  };
  const clave = superficie === "L" ? "P" : superficie === "I" ? "O" : superficie;
  return pts[clave] ? pts[clave].map((p) => p.join(",")).join(" ") : null;
}

function FormasLocales({ info, hallazgos }: { info: InfoPieza; hallazgos: HallazgoFila[] }) {
  const { box, n, t, a, b } = info;
  const marco = `matrix(${n[0]} ${n[1]} ${t[0]} ${t[1]} ${box.cx} ${box.cy})`;
  const formas: React.ReactNode[] = [];

  for (const h of hallazgos) {
    const def = HALLAZGO_POR_CODIGO[h.codigo_nts];
    if (!def) continue;
    const c = hex(h.color);

    if (def.dibujo === "superficie_pintada" || def.dibujo === "contorno_superficie") {
      const pintar = def.dibujo === "superficie_pintada";
      formas.push(
        <g key={h.id} clipPath={`url(#cp-${info.pos})`}>
          <g transform={marco}>
            {h.superficies.map((s) => {
              const pts = poligono(s, a, b);
              return pts ? (
                <polygon
                  key={s}
                  points={pts}
                  fill={pintar ? c : "none"}
                  fillOpacity={pintar ? 0.7 : 0}
                  stroke={c}
                  strokeWidth={pintar ? 1 : 3}
                />
              ) : null;
            })}
          </g>
        </g>,
      );
    } else if (def.dibujo === "corona_cuadrado") {
      formas.push(
        <rect key={h.id} x={box.cx - box.hw - 3} y={box.cy - box.hh - 3} width={2 * box.hw + 6} height={2 * box.hh + 6}
          fill="none" stroke={c} strokeWidth={2.5} />,
      );
    } else if (def.dibujo === "aspa") {
      formas.push(
        <g key={h.id} stroke={c} strokeWidth={3.5} strokeLinecap="round">
          <line x1={box.cx - box.hw} y1={box.cy - box.hh} x2={box.cx + box.hw} y2={box.cy + box.hh} />
          <line x1={box.cx - box.hw} y1={box.cy + box.hh} x2={box.cx + box.hw} y2={box.cy - box.hh} />
        </g>,
      );
    } else if (def.dibujo === "fractura" && h.zona !== "raiz") {
      formas.push(
        <line key={h.id} stroke={c} strokeWidth={3} strokeLinecap="round"
          x1={box.cx - box.hw * 0.8} y1={box.cy - box.hh * 0.35} x2={box.cx + box.hw * 0.8} y2={box.cy + box.hh * 0.45} />,
      );
    } else if (DIBUJOS_PIEZA.includes(def.dibujo) || (def.dibujo === "fractura" && h.zona === "raiz")) {
      formas.push(<TrazoPieza key={h.id} h={h} def={def} info={info} c={c} />);
    } else if (def.dibujo === "flecha_curva") {
      const r = Math.min(box.hw, box.hh) * 0.6;
      const x0 = box.cx + r * Math.cos(-2.4), y0 = box.cy + r * Math.sin(-2.4);
      const x1 = box.cx + r * Math.cos(0.9), y1 = box.cy + r * Math.sin(0.9);
      formas.push(
        <path key={h.id} d={`M ${x0} ${y0} A ${r} ${r} 0 1 1 ${x1} ${y1}`} fill="none" stroke={c} strokeWidth={2.5}
          markerEnd={`url(#flecha-${h.color})`} />,
      );
    }
  }
  return <>{formas}</>;
}

export function CapaSimbolos({ hallazgos, denticion, activa }: { hallazgos: HallazgoFila[]; denticion: Denticion; activa: number | null }) {
  const piezas = piezasDe(denticion);
  const infos = new Map<number, InfoPieza>();
  for (const p of piezas) {
    const i = infoPieza(p);
    if (i) infos.set(p, i);
  }

  // Hallazgos por pieza (los de rango también cuentan en la pieza final para la sigla)
  const porPieza = new Map<number, HallazgoFila[]>();
  const empujar = (fdi: number, h: HallazgoFila) => porPieza.set(fdi, [...(porPieza.get(fdi) ?? []), h]);
  for (const h of hallazgos) {
    if (!infos.has(h.pieza_fdi) && !(h.pieza_fdi_fin && infos.has(h.pieza_fdi_fin))) continue;
    empujar(h.pieza_fdi, h);
    if (h.pieza_fdi_fin) empujar(h.pieza_fdi_fin, h);
  }

  // Piezas cuyo número se desplaza hacia afuera para dejar libre la franja de la raíz / ápices
  const desplazadas = new Set<number>();
  for (const h of hallazgos) {
    const def = HALLAZGO_POR_CODIGO[h.codigo_nts];
    if (!def) continue;
    if (DIBUJOS_RAIZ.includes(def.dibujo) || (def.dibujo === "fractura" && h.zona === "raiz")) desplazadas.add(h.pieza_fdi);
    if (DIBUJOS_APICE.includes(def.dibujo) && h.pieza_fdi_fin) tramoArco(h.pieza_fdi, h.pieza_fdi_fin)?.forEach((f) => desplazadas.add(f));
  }

  const capaPantalla: React.ReactNode[] = [];
  for (const [fdi, info] of infos) {
    const base = desplazadas.has(fdi) ? ANCHO_RAIZ + 4 : 0;
    const [x, y] = puntoRecuadro(info, base);
    const lista = porPieza.get(fdi) ?? [];
    capaPantalla.push(
      <text key={`n${fdi}`} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={11}
        fontWeight={fdi === activa ? 800 : 600} fill={fdi === activa ? "#0f766e" : "#64748b"}>
        {fdi}
      </text>,
    );

    const [nx, ny] = normalPantalla(info);
    let desplazamiento = base + 14; // distancia acumulada a lo largo de la normal (siglas apiladas hacia afuera)
    lista.forEach((h) => {
      const def = HALLAZGO_POR_CODIGO[h.codigo_nts];
      if (!def) return;
      const c = hex(h.color);
      const texto = def.dibujo === "circulo_s" ? "" : siglaVisible(def, h.zona);
      if (texto) {
        const [sx, sy] = puntoRecuadro(info, desplazamiento);
        // el siguiente recuadro se separa según el ancho del texto cuando la normal es horizontal
        desplazamiento += Math.abs(nx) * (texto.length * 6.5 + 4) + Math.abs(ny) * 11;
        capaPantalla.push(
          <text key={`s${fdi}-${h.id}`} x={sx} y={sy} textAnchor="middle" dominantBaseline="central" fontSize={10}
            fontWeight={700} fill={c}>
            {texto}
          </text>,
        );
      }
      if (fdi !== h.pieza_fdi) return; // símbolos alrededor del número: una sola vez por hallazgo
      if (def.dibujo === "triangulo") {
        capaPantalla.push(<polygon key={`t${h.id}`} points={`${x},${y - 11} ${x - 11},${y + 8} ${x + 11},${y + 8}`}
          fill="none" stroke={c} strokeWidth={1.8} />);
      } else if (def.dibujo === "circulo") {
        capaPantalla.push(<circle key={`c${h.id}`} cx={x} cy={y} r={11} fill="none" stroke={c} strokeWidth={1.8} />);
      } else if ((def.dibujo === "dos_circulos" || def.dibujo === "circulo_s") && h.pieza_fdi_fin) {
        const fin = infos.get(h.pieza_fdi_fin);
        if (!fin) return;
        const [x2, y2] = puntoRecuadro(fin, desplazadas.has(fin.fdi) ? ANCHO_RAIZ + 4 : 0);
        if (def.dibujo === "dos_circulos") {
          capaPantalla.push(
            <g key={`f${h.id}`} fill="none" stroke={c} strokeWidth={1.8}>
              <circle cx={x} cy={y} r={13} />
              <circle cx={x2} cy={y2} r={13} />
            </g>,
          );
        } else {
          const mx = (x + x2) / 2, my = (y + y2) / 2;
          capaPantalla.push(
            <g key={`su${h.id}`}>
              <circle cx={mx} cy={my} r={8} fill="#fff" stroke={c} strokeWidth={1.8} />
              <text x={mx} y={my} textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight={800} fill={c}>S</text>
            </g>,
          );
        }
      }
    });
  }

  return (
    <svg viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`} style={ESTILO_CAPA} aria-hidden="true">
      <defs>
        {Object.entries(CONTORNO_POSICION).map(([pos, d]) => (
          <clipPath key={pos} id={`cp-${pos}`}><path d={d} /></clipPath>
        ))}
        {([["azul", AZUL], ["rojo", ROJO]] as const).map(([nombre, color]) => (
          <marker key={nombre} id={`flecha-${nombre}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill={color} />
          </marker>
        ))}
      </defs>

      {([1, 2, 3, 4] as const).map((q) => (
        <g key={q} transform={TRANSFORM_CUADRANTE[q]}>
          {[...infos.values()].filter((i) => i.q === q).map((i) => (
            <FormasLocales key={i.fdi} info={i} hallazgos={(porPieza.get(i.fdi) ?? []).filter((h) => h.pieza_fdi === i.fdi)} />
          ))}
        </g>
      ))}
      {hallazgos.filter((h) => h.pieza_fdi_fin && DIBUJOS_RANGO.includes(HALLAZGO_POR_CODIGO[h.codigo_nts]?.dibujo as Dibujo)).map((h) => (
        <TrazosRango key={`r${h.id}`} h={h} def={HALLAZGO_POR_CODIGO[h.codigo_nts]} infos={infos} c={hex(h.color)} />
      ))}
      {capaPantalla}
    </svg>
  );
}

// Re-exportado para el envoltorio (evita importar geometría en dos sitios)
export { centroPantalla, normalPantalla };
