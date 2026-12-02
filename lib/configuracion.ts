import "server-only";
import { cache } from "react";
import { HORARIO_POR_DEFECTO, leerHorario, type Horario } from "@/lib/horario";
import { leerPermisos, type MapaPermisos } from "@/lib/permisos";
import { armarMembrete, type DatosMembrete } from "@/lib/membrete";
import { createAdminClient } from "@/lib/supabase/admin";

/** Logo del consultorio incluido en el sistema (public/): se usa mientras no se cargue otro en Configuración. */
export const LOGO_POR_DEFECTO = "/logo-mego-zarate.png";

export interface Configuracion {
  razon_social: string;
  nombre_comercial: string | null;
  /** Nombre para mostrar: comercial si existe, si no la razón social. */
  nombre: string;
  ruc: string | null;
  direccion: string | null;
  ciudad: string | null;
  telefono: string | null;
  correo: string | null;
  /** Logo a mostrar: el cargado en Configuración o, si no hay, el del sistema. */
  logo_url: string | null;
  /** true si hay un logo cargado en Configuración (false = se usa el del sistema). */
  logo_personalizado: boolean;
  tiene_firma: boolean;
  firma_nombre: string | null;
  horario: Horario;
  /** Permisos editables por rol (Configuración → Permisos por rol). */
  permisos: MapaPermisos;
  duracion_cita_defecto: number;
  mensaje_pie_recibo: string | null;
  /** Encabezado de los documentos impresos (receta, recibo, plan, odontograma). */
  membrete: DatosMembrete;
  /** false si la migración 005 aún no se aplicó (se usan valores por defecto). */
  migrada: boolean;
}

/** Datos impresos en el talonario del consultorio; se usan hasta que se guarde la configuración. */
const BASE_DEFECTO = {
  razon_social: "Centro Odontológico Mego Zarate S.A.C.",
  nombre_comercial: "Mego Zárate",
  direccion: "Av. Manuel Vera Enriquez 497 - Casino Militar - Urb. Las Quintanas",
  ciudad: "Trujillo",
  telefono: "044 - 294773 - Móvil 926 911 018",
  horario: HORARIO_POR_DEFECTO,
  logo_url: LOGO_POR_DEFECTO,
};
const DEFECTO: Configuracion = {
  ...BASE_DEFECTO,
  nombre: "Mego Zárate",
  logo_personalizado: false,
  ruc: null, correo: null,
  tiene_firma: false, firma_nombre: null,
  permisos: {},
  duracion_cita_defecto: 30, mensaje_pie_recibo: null,
  membrete: armarMembrete(BASE_DEFECTO),
  migrada: false,
};

/**
 * La configuración casi nunca cambia: se guarda en memoria 2 minutos (y se descarta al guardar cambios), así que
 * navegar por el sistema NO consulta la base en cada página. Se lee con el cliente de servicio porque no es dato sensible
 * (la firma solo se expone como «existe / no existe»).
 */
const TTL_MS = 2 * 60_000;
let memoria: { t: number; valor: Configuracion } | null = null;

export function invalidarConfiguracion() {
  memoria = null;
}

async function leer(): Promise<Configuracion> {
  const { data, error } = await createAdminClient().from("configuracion_centro").select("*").eq("id", 1).maybeSingle();
  if (error || !data) return DEFECTO; // tabla inexistente (migración pendiente) o sin fila
  const version = Date.parse(data.updated_at) || 0;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const horario = leerHorario(data.horario);
  const logo_url = data.logo_path ? `${base}/storage/v1/object/public/marca/${data.logo_path}?v=${version}` : LOGO_POR_DEFECTO;
  return {
    razon_social: data.razon_social,
    nombre_comercial: data.nombre_comercial,
    nombre: data.nombre_comercial?.trim() || data.razon_social,
    ruc: data.ruc, direccion: data.direccion, ciudad: data.ciudad, telefono: data.telefono, correo: data.correo,
    logo_url,
    logo_personalizado: !!data.logo_path,
    tiene_firma: !!data.firma_path,
    firma_nombre: data.firma_nombre,
    horario,
    permisos: leerPermisos((data as { permisos?: unknown }).permisos),
    duracion_cita_defecto: data.duracion_cita_defecto,
    mensaje_pie_recibo: data.mensaje_pie_recibo,
    membrete: armarMembrete({ nombre_comercial: data.nombre_comercial, razon_social: data.razon_social, direccion: data.direccion, ciudad: data.ciudad, telefono: data.telefono, horario, logo_url }),
    migrada: true,
  };
}

/** Configuración vigente del centro (memoria + una resolución por petición). */
export const obtenerConfiguracion = cache(async (): Promise<Configuracion> => {
  if (memoria && Date.now() - memoria.t < TTL_MS) return memoria.valor;
  const valor = await leer().catch(() => DEFECTO);
  if (valor.migrada) memoria = { t: Date.now(), valor }; // si la tabla no existe, se reintenta en la siguiente petición
  return valor;
});
