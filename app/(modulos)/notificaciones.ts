"use server";

import { obtenerPerfil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export interface Notificacion {
  id: string;
  titulo: string;
  detalle: string;
  href: string;
}

/** Suma `n` días a una fecha AAAA-MM-DD sin pasar por zonas horarias. */
function sumarDiasIso(iso: string, n: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * Avisos reales calculados al momento (no se guardan ni se consultan en segundo plano):
 *  - citas de hoy que aún no se atienden ni se cancelan,
 *  - citas de mañana sin recordatorio enviado.
 */
export async function obtenerNotificaciones(): Promise<Notificacion[]> {
  const perfil = await obtenerPerfil();
  if (!perfil) return [];

  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const manana = sumarDiasIso(hoy, 1);
  const supabase = await createClient();

  const [porAtender, sinRecordatorio] = await Promise.all([
    supabase.from("citas").select("id", { count: "exact", head: true }).eq("fecha", hoy).in("estado", ["programada", "confirmada"]),
    supabase.from("citas").select("id", { count: "exact", head: true }).eq("fecha", manana).in("estado", ["programada", "confirmada"]).is("recordatorio_enviado_en", null),
  ]);

  const lista: Notificacion[] = [];
  const hoyN = porAtender.count ?? 0;
  const mananaN = sinRecordatorio.count ?? 0;
  if (hoyN > 0) lista.push({ id: "hoy", titulo: `${hoyN} ${hoyN === 1 ? "cita pendiente" : "citas pendientes"} hoy`, detalle: "Programadas o confirmadas, aún sin atender.", href: "/dashboard" });
  if (mananaN > 0) lista.push({ id: "recordatorios", titulo: `${mananaN} ${mananaN === 1 ? "recordatorio" : "recordatorios"} por enviar`, detalle: "Citas de mañana sin aviso por WhatsApp.", href: "/citas" });
  return lista;
}
