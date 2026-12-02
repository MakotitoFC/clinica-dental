import type { Color, Estado } from "./nomenclaturaMinsa";

export interface HallazgoFila {
  id: string;
  odontograma_id: string;
  pieza_fdi: number;
  pieza_fdi_fin: number | null;
  superficies: string[];
  zona: "corona" | "raiz" | null;
  codigo_nts: string;
  estado: Estado;
  color: Color;
  descripcion: string | null;
  plan_detalle_id: string | null;
  fecha: string;
  autor: string; //  nombre ya resuelto
  procedimiento: string | null; // texto del procedimiento del plan (evolución)
}

export interface OdontogramaFila {
  id: string;
  tipo: "inicial" | "evolucion";
  estado: "borrador" | "firmado";
  firmado_por_nombre: string | null;
  firmado_en: string | null;
  especificaciones: string | null;
  observaciones: string | null;
  hallazgos: HallazgoFila[];
}

export interface EpisodioFila {
  id: string;
  estado: "activo" | "culminado";
  fecha_inicio: string;
  fecha_cierre: string | null;
  inicial: OdontogramaFila | null;
  evolucion: OdontogramaFila | null;
}

export interface ProcedimientoCulminado {
  id: string;
  procedimiento: string;
  pieza_fdi: number | null;
  superficies: string[];
}
