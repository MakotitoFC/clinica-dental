import { hora12 } from "@/lib/fechas";
import { aMin, type Horario } from "@/lib/horario";

/** Datos del membrete (encabezado) de los documentos impresos: receta, recibo, plan de tratamiento, odontograma. */
export interface DatosMembrete {
  titulo: string; //          "Mego Zárate"
  subtitulo: string; //       "Consultorio Odontológico"
  direccion: string | null;
  telefonos: string | null;
  horario: string | null; //  "Atención de: 8:00 a. m. a 1:00 p. m. - 4:00 p. m. a 8:00 p. m."
  logoUrl: string | null;
}

/** "Atención de: 6:00 a. m. a 12:00 p. m. - 4:00 p. m. a 8:00 p. m." (mismo formato del talonario). */
export function textoHorarioMembrete(h: Horario): string {
  const f = (s: string) => (s === "24:00" ? "12:00 a. m." : hora12(s));
  const bloques = [...h.bloques].sort((a, b) => aMin(a.inicio) - aMin(b.inicio)).map((b) => `${f(b.inicio)} a ${f(b.fin)}`);
  return `Atención de: ${bloques.join(" - ")}`;
}

/** Arma el membrete a partir de la configuración del centro (ver lib/configuracion.ts). */
export function armarMembrete(c: {
  nombre_comercial: string | null;
  razon_social: string;
  direccion: string | null;
  ciudad: string | null;
  telefono: string | null;
  horario: Horario;
  logo_url: string | null;
}): DatosMembrete {
  const direccion = [c.direccion, c.ciudad].filter((x) => x && x.trim()).join(" - ") || null;
  return {
    titulo: c.nombre_comercial?.trim() || c.razon_social,
    subtitulo: "Consultorio Odontológico",
    direccion,
    telefonos: c.telefono?.trim() || null,
    horario: textoHorarioMembrete(c.horario),
    logoUrl: c.logo_url,
  };
}
