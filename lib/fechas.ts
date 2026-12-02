/** Utilidades de fecha en hora LOCAL (Perú no tiene horario de verano). Nunca usar toISOString() para fechas de calendario: desplaza el día por UTC. */

const dos = (n: number) => String(n).padStart(2, "0");

export const aIso = (d: Date): string => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;

export function desdeIso(iso: string): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
}

export const hoyIso = (): string => aIso(new Date());

export function sumarDias(d: Date, n: number): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() + n);
  return r;
}

export function lunesDe(d: Date): Date {
  const dia = d.getDay(); // 0 = domingo
  return sumarDias(d, dia === 0 ? -6 : 1 - dia);
}

export const aMinutos = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const deMinutos = (min: number): string => `${dos(Math.floor(min / 60))}:${dos(min % 60)}`;

/** "14:00" -> "2:00 p. m." */
export function hora12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${dos(m)} ${h < 12 ? "a. m." : "p. m."}`;
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const DIAS_CORTOS = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"];
export const nombreMes = (m: number) => MESES[m];

/** "2026-10-05" -> "lunes 5 de octubre" */
export function fechaLarga(iso: string): string {
  const d = desdeIso(iso);
  return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

/** Cuadrícula de un mes: 6 semanas (lunes a domingo) que cubren el mes. */
export function cuadriculaMes(anio: number, mes: number): Date[] {
  const inicio = lunesDe(new Date(anio, mes, 1));
  return Array.from({ length: 42 }, (_, i) => sumarDias(inicio, i));
}
