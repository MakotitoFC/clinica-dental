/**
 * Horario de atención del consultorio. Se configura en la pantalla «Configuración» (tabla `configuracion_centro`)
 * y se aplica en el calendario, el formulario de citas y las Server Actions. Este archivo solo contiene lógica pura
 * (sin acceso a datos), así que lo usan tanto el cliente como el servidor.
 */
export interface Bloque {
  inicio: string; // "HH:MM"
  fin: string; //    "HH:MM" (puede ser "24:00")
}
export interface Horario {
  bloques: Bloque[];
}

/** Valor inicial (6:00–12:00 y 16:00–20:00) mientras no haya configuración guardada. */
export const HORARIO_POR_DEFECTO: Horario = {
  bloques: [{ inicio: "06:00", fin: "12:00" }, { inicio: "16:00", fin: "20:00" }],
};

export const aMin = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const aHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** Bloques ordenados con minutos numéricos. */
export function bloquesEnMinutos(h: Horario): { inicio: number; fin: number }[] {
  return [...h.bloques].map((b) => ({ inicio: aMin(b.inicio), fin: aMin(b.fin) })).sort((a, b) => a.inicio - b.inicio);
}

/** "6:00 a 12:00 y de 16:00 a 20:00" */
export function textoHorario(h: Horario): string {
  const f = (s: string) => `${Number(s.slice(0, 2))}:${s.slice(3, 5)}`;
  return [...h.bloques].sort((a, b) => aMin(a.inicio) - aMin(b.inicio)).map((b) => `${f(b.inicio)} a ${f(b.fin)}`).join(" y de ");
}

/** La hora de inicio cae dentro de algún bloque de atención. */
export function inicioValido(h: Horario, horaInicio: string): boolean {
  const m = aMin(horaInicio);
  return bloquesEnMinutos(h).some((b) => m >= b.inicio && m < b.fin);
}

/** La cita completa (inicio + duración) cabe dentro de un mismo bloque, sin cruzar un descanso. */
export function dentroDeHorario(h: Horario, horaInicio: string, duracionMin: number): boolean {
  const ini = aMin(horaInicio);
  return bloquesEnMinutos(h).some((b) => ini >= b.inicio && ini + duracionMin <= b.fin);
}

/** Horas de inicio válidas (cada `paso` minutos) dentro de los bloques, en formato "HH:MM". */
export function horasDeInicio(h: Horario, paso = 15): string[] {
  const salida: string[] = [];
  for (const b of bloquesEnMinutos(h)) for (let m = b.inicio; m + paso <= b.fin; m += paso) salida.push(aHHMM(m));
  return salida;
}

/** Todas las horas del día cada `paso` minutos (para elegir el inicio/fin de un bloque). */
export function horasDelDia(paso = 15, incluir24 = false): string[] {
  const salida: string[] = [];
  for (let m = 0; m < 24 * 60; m += paso) salida.push(aHHMM(m));
  if (incluir24) salida.push("24:00");
  return salida;
}

/** Normaliza lo que viene de la base (jsonb) a un Horario válido; si no sirve, usa el valor por defecto. */
export function leerHorario(valor: unknown): Horario {
  const bloques = (valor as { bloques?: unknown } | null)?.bloques;
  if (!Array.isArray(bloques) || bloques.length === 0) return HORARIO_POR_DEFECTO;
  const ok = bloques.every((b) => typeof b?.inicio === "string" && typeof b?.fin === "string" && /^\d{2}:\d{2}$/.test(b.inicio) && /^\d{2}:\d{2}$/.test(b.fin));
  return ok ? { bloques: bloques.map((b) => ({ inicio: b.inicio, fin: b.fin })) } : HORARIO_POR_DEFECTO;
}

/** Valida un horario editado por el usuario; devuelve el mensaje de error o null. */
export function errorDeHorario(h: Horario): string | null {
  if (h.bloques.length < 1 || h.bloques.length > 4) return "El horario debe tener entre 1 y 4 bloques.";
  const orden = bloquesEnMinutos(h);
  for (let i = 0; i < orden.length; i++) {
    if (orden[i].fin <= orden[i].inicio) return "En cada bloque la hora de fin debe ser posterior a la de inicio.";
    if (i > 0 && orden[i].inicio < orden[i - 1].fin) return "Los bloques de atención no pueden superponerse.";
  }
  return null;
}
