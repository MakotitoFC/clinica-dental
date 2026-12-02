export const soles = (n: number | string): string =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(Number(n));

/** Redondea a 2 decimales evitando errores de coma flotante. */
export const redondear = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

const UNIDADES = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince",
  "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

function menorMil(n: number): string {
  if (n === 100) return "cien";
  const c = Math.floor(n / 100), r = n % 100;
  const partes: string[] = [];
  if (c) partes.push(CENTENAS[c]);
  if (r < 30) { if (r) partes.push(UNIDADES[r]); }
  else { const d = Math.floor(r / 10), u = r % 10; partes.push(u ? `${DECENAS[d]} y ${UNIDADES[u]}` : DECENAS[d]); }
  return partes.join(" ");
}

function entero(n: number): string {
  if (n === 0) return "cero";
  const millones = Math.floor(n / 1_000_000), miles = Math.floor((n % 1_000_000) / 1000), resto = n % 1000;
  const partes: string[] = [];
  if (millones) partes.push(millones === 1 ? "un millón" : `${menorMil(millones)} millones`);
  if (miles) partes.push(miles === 1 ? "mil" : `${menorMil(miles).replace(/veintiuno$/, "veintiún").replace(/uno$/, "un")} mil`);
  if (resto) partes.push(menorMil(resto));
  return partes.join(" ");
}

/** 1250.5 -> "MIL DOSCIENTOS CINCUENTA CON 50/100 SOLES" */
export function montoEnLetras(monto: number): string {
  const total = Math.round(monto * 100);
  const e = Math.floor(total / 100), c = total % 100;
  return `${entero(e)} con ${String(c).padStart(2, "0")}/100 soles`.toUpperCase();
}

export const numeroRecibo = (n: number): string => `R-${String(n).padStart(6, "0")}`;

