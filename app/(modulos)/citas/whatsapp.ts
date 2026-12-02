import { fechaLarga, hora12 } from "@/lib/fechas";
import type { Cita } from "./tipos";


export type TipoMensaje = "recordatorio" | "cancelacion" | "reprogramacion";

function primerNombre(c: Cita) {
  return c.paciente_nombre.split(",").pop()?.trim().split(" ")[0] ?? "";
}

export function mensajeWhatsApp(tipo: TipoMensaje, c: Cita, nueva: { fecha: string; hora_inicio: string } | undefined, CONSULTORIO: string): string {
  const nombre = primerNombre(c);
  const cuando = `${fechaLarga(c.fecha)} a las ${hora12(c.hora_inicio)}`;
  switch (tipo) {
    case "recordatorio":
      return `Hola ${nombre}, le recordamos su cita en ${CONSULTORIO} el ${cuando}. Por favor confirme su asistencia respondiendo este mensaje. ¡Lo esperamos!`;
    case "cancelacion":
      return `Hola ${nombre}, lamentamos informarle que su cita del ${cuando} en ${CONSULTORIO} ha sido cancelada. Escríbanos para coordinar una nueva fecha.`;
    case "reprogramacion":
      return nueva
        ? `Hola ${nombre}, su cita en ${CONSULTORIO} fue reprogramada: pasa del ${cuando} al ${fechaLarga(nueva.fecha)} a las ${hora12(nueva.hora_inicio)}. Por favor confirme su asistencia.`
        : `Hola ${nombre}, su cita del ${cuando} en ${CONSULTORIO} será reprogramada. Le escribiremos con la nueva fecha.`;
  }
}

/** Enlace wa.me con el mensaje codificado. Devuelve null si el paciente no tiene un celular válido de 9 dígitos. */
export function enlaceWhatsApp(celular: string | null, mensaje: string): string | null {
  if (!celular || !/^9\d{8}$/.test(celular.trim())) return null;
  return `https://wa.me/51${celular.trim()}?text=${encodeURIComponent(mensaje)}`;
}
