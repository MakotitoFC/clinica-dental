export const ESTADOS_CITA = ["programada", "confirmada", "llego", "atendida", "cancelada", "reprogramada", "no_asistio"] as const;

/** Tipo de cita (catálogo editable en Configuración): `cobra` indica si se espera un cobro. */
export interface TipoCita { codigo: string; nombre: string; cobra: boolean; color: string }
export type EstadoCita = (typeof ESTADOS_CITA)[number];

export const ETIQUETA_ESTADO: Record<EstadoCita, string> = {
  programada: "Programada",
  confirmada: "Confirmada",
  llego: "Llegó",
  atendida: "Atendida",
  cancelada: "Cancelada",
  reprogramada: "Reprogramada",
  no_asistio: "No asistió",
};

/** Colores por estado (sólido para el borde, fondo suave y texto). */
export const COLOR_ESTADO: Record<EstadoCita, { solido: string; fondo: string; texto: string }> = {
  programada: { solido: "#016d94", fondo: "#e6f4f9", texto: "#015a7a" },
  confirmada: { solido: "#27ae60", fondo: "#e9f8ef", texto: "#1d8449" },
  llego: { solido: "#0ea5e9", fondo: "#e0f2fe", texto: "#0369a1" },
  atendida: { solido: "#5d6d7e", fondo: "#eef1f3", texto: "#48545f" },
  cancelada: { solido: "#e74c3c", fondo: "#fdecea", texto: "#b93327" },
  reprogramada: { solido: "#f39c12", fondo: "#fef4e3", texto: "#b4740d" },
  no_asistio: { solido: "#8e5ea2", fondo: "#f4eef8", texto: "#6b4580" },
};

/** Estados que ocupan el horario del odontólogo (los demás liberan el espacio). */
export const OCUPAN_HORARIO: readonly EstadoCita[] = ["programada", "confirmada", "llego", "atendida"];

export interface Cita {
  id: string;
  paciente_id: string;
  paciente_nombre: string;
  paciente_celular: string | null;
  odontologo_id: string;
  odontologo_nombre: string;
  fecha: string; //        YYYY-MM-DD
  hora_inicio: string; //  HH:MM
  duracion_min: number;
  motivo: string;
  tipo: string; //          código del tipo (catálogo tipos_cita)
  tipo_nombre: string;
  tipo_cobra: boolean;
  tipo_color: string;
  estado: EstadoCita;
  observaciones: string | null;
  recordatorio_enviado_en: string | null;
}

export interface Odontologo {
  id: string;
  nombre: string;
}

