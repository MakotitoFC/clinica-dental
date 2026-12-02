/**
 * Geometría del odontograma. Convierte entre la numeración FDI real y los ids internos de
 * react-odontogram (layout "circle", viewBox 409x694) y calcula dónde queda cada pieza.
 *
 * Los TOOTH_BOX son las cajas medidas (getBBox) de los 8 contornos del paquete.
 */

export type Denticion = "adulto" | "infantil";

export const VIEWBOX_W = 409;
export const VIEWBOX_H = 694;

/** Piezas FDI de cada dentición, en el orden del gráfico oficial (derecha del paciente a la izquierda de la imagen). */
export const CUADRANTES: Record<Denticion, number[]> = { adulto: [1, 2, 3, 4], infantil: [5, 6, 7, 8] };
export const PIEZAS_POR_CUADRANTE: Record<Denticion, number> = { adulto: 8, infantil: 5 };

export function piezasDe(d: Denticion): number[] {
  return CUADRANTES[d].flatMap((q) => Array.from({ length: PIEZAS_POR_CUADRANTE[d] }, (_, i) => q * 10 + i + 1));
}

export function denticionDePieza(fdi: number): Denticion {
  return fdi >= 50 ? "infantil" : "adulto";
}

/**
 * react-odontogram dibuja su cuadrante "3" abajo a la IZQUIERDA de la imagen y el "4" abajo a la
 * derecha, al revés de la convención FDI (derecha del paciente = izquierda de la imagen). Se corrige
 * intercambiando 3 <-> 4 en el límite con la librería, sin tocar el paquete.
 */
function swap34(permanente: number): number {
  const q = Math.floor(permanente / 10);
  const u = permanente % 10;
  return q === 3 ? 40 + u : q === 4 ? 30 + u : permanente;
}

/** FDI real (11-48 / 51-85) -> id interno de la librería. */
export function aIdLibreria(fdi: number): string {
  const permanente = fdi >= 50 ? fdi - 40 : fdi;
  return `teeth-${swap34(permanente)}`;
}

/** Número FDI que informa la librería (notations.fdi) -> FDI real. */
export function desdeFdiLibreria(fdiLibreria: string, denticion: Denticion): number {
  const permanente = swap34(Number(fdiLibreria));
  return denticion === "infantil" ? permanente + 40 : permanente;
}

const TOOTH_BOX: Record<number, { cx: number; cy: number; hw: number; hh: number }> = {
  1: { cx: 179.1, cy: 30.9, hw: 24.9, hh: 29.8 },
  2: { cx: 133.2, cy: 36.1, hw: 21.6, hh: 26.8 },
  3: { cx: 101.1, cy: 56.9, hw: 27.1, hh: 24.3 },
  4: { cx: 76.8, cy: 87.0, hw: 28.3, hh: 22.4 },
  5: { cx: 59.5, cy: 121.0, hw: 30.1, hh: 20.6 },
  6: { cx: 43.1, cy: 170.6, hw: 36.5, hh: 32.7 },
  7: { cx: 35.2, cy: 233.5, hw: 34.6, hh: 29.5 },
  8: { cx: 32.3, cy: 290.1, hw: 31.6, hh: 27.2 },
};
const ARCH_CENTER: [number, number] = [82.5, 128.3];
const MID_X = VIEWBOX_W / 2;
const LABEL_MARGIN = 8;

/** Transform SVG de cada cuadrante de la librería (mismas matrices que `oldquadrants`). */
export const TRANSFORM_CUADRANTE: Record<1 | 2 | 3 | 4, string> = {
  1: "",
  2: "scale(-1, 1) translate(-409, 0)",
  3: "scale(1, -1) translate(0, -694)",
  4: "scale(-1, -1) translate(-409, -694)",
};
const A_PANTALLA: Record<1 | 2 | 3 | 4, (x: number, y: number) => [number, number]> = {
  1: (x, y) => [x, y],
  2: (x, y) => [VIEWBOX_W - x, y],
  3: (x, y) => [x, VIEWBOX_H - y],
  4: (x, y) => [VIEWBOX_W - x, VIEWBOX_H - y],
};

function vecino(pos: number, dir: 1 | -1): { cx: number; cy: number } {
  const n = pos + dir;
  if (n >= 1 && n <= 8) return TOOTH_BOX[n];
  if (n === 0) return { cx: 2 * MID_X - TOOTH_BOX[2].cx, cy: TOOTH_BOX[2].cy };
  return TOOTH_BOX[8];
}

/** Tangente unitaria del arco (hacia distal) y normal unitaria (hacia afuera = vestibular). */
function ejes(pos: number): { t: [number, number]; n: [number, number] } {
  const prev = vecino(pos, -1);
  const next = vecino(pos, 1);
  const tx = next.cx - prev.cx;
  const ty = next.cy - prev.cy;
  const lt = Math.hypot(tx, ty) || 1;
  let nx = -ty;
  let ny = tx;
  const box = TOOTH_BOX[pos];
  if (nx * (box.cx - ARCH_CENTER[0]) + ny * (box.cy - ARCH_CENTER[1]) < 0) {
    nx = -nx;
    ny = -ny;
  }
  const ln = Math.hypot(nx, ny) || 1;
  return { t: [tx / lt, ty / lt], n: [nx / ln, ny / ln] };
}

export interface InfoPieza {
  fdi: number;
  /** Cuadrante de la librería (1-4, ya con 3<->4 intercambiado) y posición 1-8. */
  q: 1 | 2 | 3 | 4;
  pos: number;
  box: { cx: number; cy: number; hw: number; hh: number };
  /** Marco local de la pieza: n = hacia vestibular, t = hacia distal; a, b = semiejes. */
  n: [number, number];
  t: [number, number];
  a: number;
  b: number;
  /** Distancia del centro hasta el borde de la caja siguiendo n (para ubicar números/siglas). */
  borde: number;
}

export function infoPieza(fdi: number): InfoPieza | null {
  const permanente = fdi >= 50 ? fdi - 40 : fdi;
  const lib = swap34(permanente);
  const q = Math.floor(lib / 10) as 1 | 2 | 3 | 4;
  const pos = lib % 10;
  const box = TOOTH_BOX[pos];
  if (!box || q < 1 || q > 4) return null;
  const { t, n } = ejes(pos);
  const ext = (v: [number, number]) =>
    Math.min(v[0] !== 0 ? box.hw / Math.abs(v[0]) : Infinity, v[1] !== 0 ? box.hh / Math.abs(v[1]) : Infinity);
  return { fdi, q, pos, box, n, t, a: ext(n) * 1.05, b: ext(t) * 1.05, borde: ext(n) };
}

/** Punto en coordenadas de pantalla (viewBox completo) a `extra` unidades más allá del número de la pieza. */
export function puntoRecuadro(info: InfoPieza, extra = 0): [number, number] {
  const d = info.borde + LABEL_MARGIN + extra;
  return A_PANTALLA[info.q](info.box.cx + info.n[0] * d, info.box.cy + info.n[1] * d);
}

/** Centro de la corona en coordenadas de pantalla. */
export function centroPantalla(info: InfoPieza): [number, number] {
  return A_PANTALLA[info.q](info.box.cx, info.box.cy);
}

/** Dirección (unitaria) hacia afuera de la pieza en coordenadas de pantalla. */
export function normalPantalla(info: InfoPieza): [number, number] {
  const [x0, y0] = centroPantalla(info);
  const [x1, y1] = A_PANTALLA[info.q](info.box.cx + info.n[0], info.box.cy + info.n[1]);
  return [x1 - x0, y1 - y0];
}

/** Recorte vertical de la dentición infantil (5 piezas/cuadrante): evita el hueco del centro. */
export const INFANTIL_CROP_Y = 180;
export const INFANTIL_MARGEN = 35;

// ── Arcadas y tramos de piezas ───────────────────────────────────────────────
export type Arco = "sup-perm" | "inf-perm" | "sup-dec" | "inf-dec";

const rango = (de: number, a: number) => Array.from({ length: Math.abs(a - de) + 1 }, (_, i) => (de <= a ? de + i : de - i));
/** Piezas de cada arcada en orden de izquierda a derecha de la IMAGEN (derecha del paciente primero). */
const SECUENCIA: Record<Arco, number[]> = {
  "sup-perm": [...rango(18, 11), ...rango(21, 28)],
  "inf-perm": [...rango(48, 41), ...rango(31, 38)],
  "sup-dec": [...rango(55, 51), ...rango(61, 65)],
  "inf-dec": [...rango(85, 81), ...rango(71, 75)],
};

export function arcoDe(fdi: number): Arco | null {
  for (const [arco, piezas] of Object.entries(SECUENCIA) as [Arco, number[]][]) if (piezas.includes(fdi)) return arco;
  return null;
}

/** Piezas entre `a` y `b` (ambas incluidas) de la misma arcada, en el orden del gráfico; null si son de arcadas distintas. */
export function tramoArco(a: number, b: number): number[] | null {
  const arco = arcoDe(a);
  if (!arco || arco !== arcoDe(b)) return null;
  const seq = SECUENCIA[arco];
  const i = seq.indexOf(a), j = seq.indexOf(b);
  return seq.slice(Math.min(i, j), Math.max(i, j) + 1);
}

export function sonAdyacentes(a: number, b: number): boolean {
  const t = tramoArco(a, b);
  return !!t && t.length === 2;
}
