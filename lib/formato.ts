/** "2024-03-05" -> "05/03/2024" (sin pasar por Date para evitar desfases de zona horaria). */
export function formatearFecha(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

export function calcularEdad(fechaNacimiento: string): number {
  const [a, m, d] = fechaNacimiento.split("-").map(Number);
  const hoy = new Date();
  let edad = hoy.getFullYear() - a;
  if (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d)) edad--;
  return edad;
}

export function nombreCompleto(p: { nombres: string; apellido_paterno: string; apellido_materno?: string | null }) {
  return `${p.apellido_paterno} ${p.apellido_materno ?? ""}, ${p.nombres}`.replace(/\s+,/, ",");
}

/** Nombre abreviado para espacios reducidos: «Centro Odontológico Mego Zarate S.A.C.» → «Mego Zarate». */
export function nombreCorto(nombre: string): string {
  const corto = nombre.replace(/^centro\s+odontol[oó]gico\s+/i, "").replace(/\s+s\.?\s?a\.?\s?c\.?$/i, "").trim();
  return corto || nombre;
}
