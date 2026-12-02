/**
 * Trazos que la NTS N.° 150 dibuja SOBRE la dentadura (numeral 5.3). Dos familias:
 *
 *  - TrazoPieza: se dibujan sobre UNA pieza, en su marco local (x = hacia afuera de la arcada / vestibular,
 *    y = hacia distal). Las que la norma ubica en la RAÍZ se trazan en la franja entre la corona y el número
 *    (la vista oclusal no muestra raíces: ver `adaptado` en nomenclaturaMinsa.ts).
 *  - TrazosRango: unen varias piezas de una arcada (prótesis, ortodoncia, edéntulo total, diastema, transposición).
 *
 * Todo se dibuja SOLO en azul o rojo (NTS 4.15).
 */
import { centroPantalla, normalPantalla, puntoRecuadro, tramoArco, type InfoPieza } from "@/lib/odontograma/geometria";
import type { HallazgoNts } from "@/lib/odontograma/nomenclaturaMinsa";
import type { HallazgoFila } from "@/lib/odontograma/tipos";

/** Franja de la raíz (en unidades del gráfico) entre el borde de la corona y el número desplazado. */
export const ANCHO_RAIZ = 22;

type Punto = [number, number];

/** Curva suave (Catmull-Rom → Bézier) por una lista de puntos. */
function rutaSuave(pts: Punto[]): string {
  if (pts.length === 0) return "";
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

/** Zig-zag que recorre los puntos (4 dientes de sierra por tramo). */
function zigzag(pts: Punto[], amplitud: number): string {
  const salida: Punto[] = [pts[0]];
  let signo = 1;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const px = -dy / len, py = dx / len;
    for (let k = 1; k <= 4; k++) {
      const f = (k - 0.5) / 4;
      salida.push([x1 + dx * f + px * amplitud * signo, y1 + dy * f + py * amplitud * signo]);
      signo = -signo;
    }
    salida.push([x2, y2]);
  }
  return salida.map((p, i) => `${i === 0 ? "M" : "L"} ${p[0]} ${p[1]}`).join(" ");
}

// ───────────────────────── Trazos sobre UNA pieza ─────────────────────────

export function TrazoPieza({ h, def, info, c }: { h: HallazgoFila; def: HallazgoNts; info: InfoPieza; c: string }) {
  const { box, n, t, a, b, borde } = info;
  const marco = `matrix(${n[0]} ${n[1]} ${t[0]} ${t[1]} ${box.cx} ${box.cy})`;
  const x0 = borde; // borde exterior de la corona; la raíz va de x0 a x0 + ANCHO_RAIZ
  const linea = { stroke: c, strokeWidth: 2.4, strokeLinecap: "round" as const, fill: "none" };
  const flecha = `url(#flecha-${h.color})`;

  let forma: React.ReactNode = null;
  switch (def.dibujo) {
    case "sellante": {
      // Recorrido del sellante: surco principal mesio-distal con ramificaciones, siguiendo las fosas y fisuras.
      const d = `M 0 ${-0.78 * b} C ${0.28 * a} ${-0.4 * b}, ${-0.28 * a} ${0.05 * b}, 0 ${0.78 * b}
                 M ${0.04 * a} ${-0.2 * b} L ${0.42 * a} ${-0.34 * b}
                 M ${-0.02 * a} ${0.3 * b} L ${-0.42 * a} ${0.46 * b}`;
      return (
        <g clipPath={`url(#cp-${info.pos})`}>
          <g transform={marco}><path d={d} {...linea} strokeWidth={2.6} /></g>
        </g>
      );
    }
    case "pulpotomia": {
      // Pulpa coronal: cámara pulpar con sus cuernos.
      const rx = 0.34 * a, ry = 0.34 * b;
      forma = (
        <g {...linea} strokeWidth={2.2}>
          <ellipse cx={0} cy={0} rx={rx} ry={ry} />
          <path d={`M ${-rx * 0.5} ${-ry * 0.8} L ${-rx * 0.9} ${-ry * 1.25} M ${rx * 0.5} ${-ry * 0.8} L ${rx * 0.9} ${-ry * 1.25}`} />
        </g>
      );
      break;
    }
    case "conducto": // TC / PC: línea recta vertical en la raíz
      forma = <line x1={x0 + 1} y1={0} x2={x0 + ANCHO_RAIZ - 2} y2={0} {...linea} />;
      break;
    case "espigo": {
      // línea vertical en la raíz unida a un cuadrado en la corona
      const s = Math.min(a, b) * 0.34;
      forma = (
        <g {...linea}>
          <rect x={-s} y={-s} width={2 * s} height={2 * s} />
          <line x1={s} y1={0} x2={x0 + ANCHO_RAIZ - 2} y2={0} />
        </g>
      );
      break;
    }
    case "erupcion": {
      // flecha en zigzag dirigida hacia el plano oclusal (hacia la corona)
      const ini = x0 + ANCHO_RAIZ - 1, fin = x0 + 2, pasos = 6;
      const pts = Array.from({ length: pasos + 1 }, (_, i) => {
        const x = ini + ((fin - ini) * i) / pasos;
        return `${i === 0 ? "M" : "L"} ${x} ${i === 0 || i === pasos ? 0 : i % 2 ? 4 : -4}`;
      }).join(" ");
      forma = <path d={pts} {...linea} strokeWidth={2} markerEnd={flecha} />;
      break;
    }
    case "extruida": // flecha recta hacia oclusal (hacia la corona)
      forma = <path d={`M ${x0 + ANCHO_RAIZ - 1} 0 L ${x0 + 3} 0`} {...linea} markerEnd={flecha} />;
      break;
    case "intruida": // flecha recta hacia apical (alejándose de la corona)
      forma = <path d={`M ${x0 + 3} 0 L ${x0 + ANCHO_RAIZ - 1} 0`} {...linea} markerEnd={flecha} />;
      break;
    case "fractura": // fractura en raíz: línea que cruza la franja de la raíz (en corona la dibuja FormasLocales)
      if (h.zona !== "raiz") return null;
      forma = <path d={`M ${x0 + 3} -7 L ${x0 + ANCHO_RAIZ - 3} 7`} {...linea} strokeWidth={3} />;
      break;
    default:
      return null;
  }
  return <g transform={marco}>{forma}</g>;
}

// ───────────────────────── Trazos que unen varias piezas ─────────────────────────

export function TrazosRango({
  h, def, infos, c,
}: { h: HallazgoFila; def: HallazgoNts; infos: Map<number, InfoPieza>; c: string }) {
  if (!h.pieza_fdi_fin) return null;
  const tramo = tramoArco(h.pieza_fdi, h.pieza_fdi_fin);
  if (!tramo) return null;
  const piezas = tramo.map((f) => infos.get(f)).filter((i): i is InfoPieza => !!i);
  if (piezas.length < 2) return null;

  /** Puntos a lo largo de la arcada; `dist` = distancia desde el centro de cada corona hacia afuera. */
  const puntos = (dist: (i: InfoPieza) => number): Punto[] =>
    piezas.map((i) => {
      const [cx, cy] = centroPantalla(i), [nx, ny] = normalPantalla(i), d = dist(i);
      return [cx + nx * d, cy + ny * d];
    });
  const linea = { stroke: c, strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  const flecha = `url(#flecha-${h.color})`;
  const extremos = [piezas[0], piezas[piezas.length - 1]];

  switch (def.dibujo) {
    case "linea_coronas": // edéntulo total: línea recta sobre las coronas
      return <path d={rutaSuave(puntos(() => 0))} {...linea} strokeWidth={3.2} />;

    case "protesis_total": // dos líneas paralelas sobre las coronas
      return (
        <g {...linea}>
          <path d={rutaSuave(puntos(() => 5))} />
          <path d={rutaSuave(puntos(() => -5))} />
        </g>
      );

    case "protesis_fija": {
      // línea (extensión del puente) a nivel de ápices + líneas verticales sobre los pilares (extremos)
      const apice = (i: InfoPieza) => i.borde + 10;
      return (
        <g {...linea}>
          <path d={rutaSuave(puntos(apice))} />
          {extremos.map((i) => {
            const [cx, cy] = centroPantalla(i), [nx, ny] = normalPantalla(i);
            return <line key={i.fdi} x1={cx + nx * (i.borde - 2)} y1={cy + ny * (i.borde - 2)} x2={cx + nx * (i.borde + 12)} y2={cy + ny * (i.borde + 12)} />;
          })}
        </g>
      );
    }

    case "protesis_removible": // dos líneas paralelas a nivel de ápices
      return (
        <g {...linea}>
          <path d={rutaSuave(puntos((i) => i.borde + 7))} />
          <path d={rutaSuave(puntos((i) => i.borde + 13))} />
        </g>
      );

    case "orto_fijo": {
      // cuadrados con cruz en los ápices de las piezas extremas, unidos por una línea recta
      const ap = (i: InfoPieza) => i.borde + 11;
      const [ex1, ex2] = [puntos(ap)[0], puntos(ap)[piezas.length - 1]];
      const s = 7;
      return (
        <g {...linea} strokeWidth={2}>
          <line x1={ex1[0]} y1={ex1[1]} x2={ex2[0]} y2={ex2[1]} />
          {[ex1, ex2].map(([x, y], k) => (
            <g key={k} fill="#fff">
              <rect x={x - s} y={y - s} width={2 * s} height={2 * s} />
              <line x1={x - s} y1={y - s} x2={x + s} y2={y + s} />
              <line x1={x - s} y1={y + s} x2={x + s} y2={y - s} />
            </g>
          ))}
        </g>
      );
    }

    case "orto_removible": // línea en zig-zag a la altura de los ápices
      return <path d={zigzag(puntos((i) => i.borde + 11), 4)} {...linea} strokeWidth={2} strokeLinejoin="miter" />;

    case "diastema": {
      // paréntesis invertido ")(" entre las dos piezas
      const [i1, i2] = [piezas[0], piezas[piezas.length - 1]];
      const [x1, y1] = centroPantalla(i1), [x2, y2] = centroPantalla(i2);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len, px = -uy, py = ux; // u = hacia la otra pieza; p = perpendicular
      const k = 4, alto = 11, abomba = 8;
      const arco = (lado: 1 | -1) => {
        const cx = mx + ux * k * lado, cy = my + uy * k * lado;
        // ")" a un lado (abomba hacia la otra pieza) y "(" al otro: juntos forman ")("
        return `M ${cx + px * alto} ${cy + py * alto} Q ${cx - ux * abomba * lado} ${cy - uy * abomba * lado} ${cx - px * alto} ${cy - py * alto}`;
      };
      return <g {...linea} strokeWidth={2.4}><path d={arco(-1)} /><path d={arco(1)} /></g>;
    }

    case "transposicion": {
      // dos flechas curvas entrecruzadas a la altura de los números
      const [i1, i2] = [piezas[0], piezas[piezas.length - 1]];
      const [x1, y1] = puntoRecuadro(i1, 16), [x2, y2] = puntoRecuadro(i2, 16);
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
      const px = -dy / len, py = dx / len, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const q = (ax: number, ay: number, bx: number, by: number, s: number) =>
        `M ${ax} ${ay} Q ${mx + px * 11 * s} ${my + py * 11 * s} ${bx} ${by}`;
      return (
        <g {...linea} strokeWidth={1.8}>
          <path d={q(x1 + px * 5, y1 + py * 5, x2 - px * 5, y2 - py * 5, 1)} markerEnd={flecha} />
          <path d={q(x2 + px * 5, y2 + py * 5, x1 - px * 5, y1 - py * 5, -1)} markerEnd={flecha} />
        </g>
      );
    }
    default:
      return null;
  }
}
